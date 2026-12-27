import { db } from '../db';
import { codexChatActive, codexEnabled, setCodexChat, prepareCodex, cancelCodex, runCodex } from './codex';

type TelegramUpdate = {
  update_id: number;
  message?: { chat: { id: number }; from?: { id: number }; text?: string };
  callback_query?: { id: string; from: { id: number }; message?: { chat: { id: number } }; data?: string };
};
type Button = { text: string; callback_data: string };
type Keyboard = { inline_keyboard: Button[][] };
const button = (text: string, callback_data: string): Button => ({ text, callback_data });
const keyboard = (...rows: Button[][]): Keyboard => ({ inline_keyboard: rows });
function menu(): Keyboard {
  return keyboard(
    [button('Platform status', 'menu:status')],
    [button('Open issues', 'menu:issues')],
    [button('AI summary', 'menu:summary')],
    [button('Toy inventory', 'menu:toys')],
    [button('Codex chat', 'menu:codex')]
  );
}

function config() {
  return { token: process.env.TELEGRAM_BOT_TOKEN, admin: process.env.TELEGRAM_ADMIN_CHAT_ID, user: process.env.TELEGRAM_ADMIN_USER_ID };
}

async function telegram(method: string, body: object) {
  const { token } = config();
  if (!token) throw new Error('Telegram is not configured');
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  }).catch(() => { throw new Error('Telegram request failed'); });
  const data = await response.json() as { ok: boolean; result: unknown };
  if (!response.ok || !data.ok) throw new Error(`Telegram ${method} failed (${response.status})`);
  return data.result;
}
async function send(chat: string, text: string, reply_markup?: Keyboard) {
  await telegram('sendMessage', { chat_id: chat, text: text.slice(0, 4000), ...(reply_markup ? { reply_markup } : {}) });
}

export async function sendAlert(alertId: number) {
  const alert = await db.alert.findUnique({ where: { id: alertId } });
  if (!alert || alert.status === 'SENT') return;
  const { admin } = config();
  if (!admin) throw new Error('Telegram admin chat is not configured');
  let message: string;
  if (alert.kind === 'FEEDBACK') {
    const feedback = await db.feedback.findUnique({ where: { id: alert.referenceId } });
    if (!feedback) throw new Error('Feedback missing');
    message = `ToyLoop feedback #${feedback.id} · ${feedback.priority} · ${feedback.category}\n${feedback.summary}\nAction: ${feedback.suggestedAction}\n/resolve ${feedback.id}`;
  } else {
    const error = await db.errorEvent.findUnique({ where: { id: alert.referenceId } });
    if (!error) throw new Error('Error event missing');
    message = `ToyLoop error #${error.id}\n${error.route}: ${error.message}\nOccurrences: ${error.occurrenceCount}`;
  }
  const reply_markup = alert.kind === 'FEEDBACK'
    ? keyboard([button('Resolve issue', `resolve:${alert.referenceId}`)], [button('Main menu', 'menu:home')])
    : keyboard([button('Main menu', 'menu:home')]);
  await send(admin, message, reply_markup);
  await db.alert.update({ where: { id: alertId }, data: { status: 'SENT', lastSentAt: new Date() } });
}

export async function handleCommand(text: string): Promise<string> {
  const [raw, ...args] = text.trim().split(/\s+/);
  const command = raw.toLowerCase().split('@')[0];
  const id = Number(args[0]);
  const validId = Number.isSafeInteger(id) && id > 0;
  switch (command) {
    case '/start':
    case '/help':
      return 'ToyLoop admin\nChoose an action below. Commands also work as text.';
    case '/status': {
      const [toys, rentals, issues, errors] = await Promise.all([
        db.toy.count(), db.rental.count({ where: { status: 'ACTIVE' } }),
        db.feedback.count({ where: { status: { not: 'RESOLVED' } } }), db.errorEvent.count(),
      ]);
      return `ToyLoop\nToys: ${toys}\nActive rentals: ${rentals}\nOpen issues: ${issues}\nError groups: ${errors}`;
    }
    case '/issues': {
      const issues = await db.feedback.findMany({ where: { status: { not: 'RESOLVED' } }, orderBy: { createdAt: 'desc' }, take: 10 });
      return issues.map(i => `#${i.id} ${i.priority ?? 'PENDING'} · ${i.title}`).join('\n') || 'No open issues.';
    }
    case '/summary': {
      const issues = await db.feedback.findMany({ where: { status: { not: 'RESOLVED' } }, orderBy: { createdAt: 'desc' }, take: 20 });
      const { summarizeFeedback } = await import('../ai/analyze');
      return summarizeFeedback(issues);
    }
    case '/resolve':
      if (!validId) return 'Usage: /resolve ID';
      if (!await db.feedback.findUnique({ where: { id } })) return 'Issue not found.';
      await db.feedback.update({ where: { id }, data: { status: 'RESOLVED' } });
      return `Issue #${id} resolved.`;
    case '/toys': {
      const toys = await db.toy.findMany({ include: { prices: true }, orderBy: { id: 'asc' } });
      return toys.map(t => {
        const price = t.prices.find(p => p.durationDays === 7)?.price;
        return `#${t.id} ${t.name} · ${t.isListed ? 'listed' : 'unavailable'} · 7d ${price === undefined ? '—' : '$' + (price / 100).toFixed(2)}`;
      }).join('\n').slice(0, 4000) || 'No toys.';
    }
    case '/update_toy': {
      const amount = args[1] ?? '';
      const price = Math.round(Number(amount) * 100);
      if (!validId || !/^\d+(\.\d{1,2})?$/.test(amount) || !Number.isSafeInteger(price) || price <= 0 || price > 1000000) return 'Usage: /update_toy ID PRICE (USD, 7-day rate)';
      if (!await db.toy.findUnique({ where: { id } })) return 'Toy not found.';
      await db.rentalPrice.upsert({ where: { toyId_durationDays: { toyId: id, durationDays: 7 } }, create: { toyId: id, durationDays: 7, price }, update: { price } });
      return `Toy #${id} 7-day price updated to $${(price / 100).toFixed(2)}.`;
    }
    case '/availability':
      if (!validId || !['true', 'false'].includes(args[1])) return 'Usage: /availability ID true|false';
      if (!await db.toy.findUnique({ where: { id } })) return 'Toy not found.';
      await db.toy.update({ where: { id }, data: { isListed: args[1] === 'true' } });
      return `Toy #${id} listing availability updated.`;
    default: return 'Unknown command. Use /start.';
  }
}

async function inputToy() {
  const row = await db.workerState.findUnique({ where: { id: 'telegram-price-input' } });
  return Number(row?.value || 0);
}
async function setInputToy(id: number) {
  await db.workerState.upsert({ where: { id: 'telegram-price-input' }, create: { id: 'telegram-price-input', value: String(id) }, update: { value: String(id) } });
}
async function showIssues(chat: string) {
  const issues = await db.feedback.findMany({ where: { status: { not: 'RESOLVED' } }, orderBy: { createdAt: 'desc' }, take: 10 });
  if (!issues.length) return send(chat, 'No open issues.', menu());
  for (const issue of issues) {
    await send(chat, `Issue #${issue.id} · ${issue.priority ?? 'PENDING'}\n${issue.title}\n${issue.summary ?? issue.message}`,
      keyboard([button('Resolve issue', `resolve:${issue.id}`)]));
  }
}
async function showToys(chat: string) {
  const toys = await db.toy.findMany({ include: { prices: true }, orderBy: { id: 'asc' } });
  for (const toy of toys) {
    const price = toy.prices.find(p => p.durationDays === 7)?.price;
    await send(chat, `#${toy.id} · ${toy.name}\n${toy.isListed ? 'Listed' : 'Unlisted'} · 7 days ${price === undefined ? '—' : '$' + (price / 100).toFixed(2)}`,
      keyboard([button('Update 7-day price', `price:${toy.id}`)], [button(toy.isListed ? 'Unlist toy' : 'List toy', `list:${toy.id}:${toy.isListed ? 0 : 1}`)]));
  }
  await send(chat, 'Inventory actions', keyboard([button('Main menu', 'menu:home')]));
}
async function codexPrompt(chat: string, text: string) {
  const nonce = await prepareCodex(text);
  await send(chat, 'Run this Codex task? It can edit files in the ToyLoop project.\n\n' + text.slice(0, 3000),
    keyboard([button('Run Codex task', 'run:' + nonce)], [button('Cancel task', 'cancel:' + nonce)]));
}
async function dispatch(chat: string, text: string) {
  const trimmed = text.trim();
  const command = trimmed.startsWith('/') ? trimmed.split(/\s+/)[0].toLowerCase().split('@')[0] : '';
  if (command === '/start' || command === '/help' || command === '/menu') {
    await send(chat, 'ToyLoop admin · Choose an action', menu()); return;
  }
  if (command === '/issues' || (command === '/resolve' && !trimmed.split(/\s+/)[1])) { await showIssues(chat); return; }
  if (command === '/toys') { await showToys(chat); return; }
  if (command === '/codex') {
    if (!codexEnabled()) { await send(chat, 'Codex chat is disabled in local configuration.', menu()); return; }
    await setInputToy(0);
    await setCodexChat(true);
    const prompt = trimmed.replace(/^\/codex(?:@\w+)?\s*/i, '');
    if (prompt) await codexPrompt(chat, prompt);
    else await send(chat, 'Codex chat is on. Send a request. You will confirm each task before it runs.',
      keyboard([button('New Codex session', 'codex:new')], [button('Exit Codex chat', 'codex:exit')]));
    return;
  }
  if (command === '/cancel') {
    await setInputToy(0); await setCodexChat(false);
    await send(chat, 'Input mode closed.', menu()); return;
  }
  if (command) { await send(chat, await handleCommand(trimmed), menu()); return; }
  const toyId = await inputToy();
  if (toyId) {
    const reply = await handleCommand(`/update_toy ${toyId} ${trimmed}`);
    await setInputToy(0); await send(chat, reply, menu()); return;
  }
  if (await codexChatActive()) { await codexPrompt(chat, trimmed); return; }
  await send(chat, 'Choose an action or open Codex chat.', menu());
}
async function callback(chat: string, data: string) {
  if (data === 'menu:home') { await send(chat, 'ToyLoop admin · Choose an action', menu()); return; }
  const menuCommands: Record<string, string> = { 'menu:status': '/status', 'menu:issues': '/issues', 'menu:summary': '/summary', 'menu:toys': '/toys', 'menu:codex': '/codex' };
  if (menuCommands[data]) { await dispatch(chat, menuCommands[data]); return; }
  const resolve = /^resolve:(\d+)$/.exec(data);
  if (resolve) { await send(chat, await handleCommand('/resolve ' + resolve[1]), menu()); return; }
  const price = /^price:(\d+)$/.exec(data);
  if (price) {
    await setCodexChat(false); await setInputToy(Number(price[1]));
    await send(chat, `Send the new 7-day USD price for toy #${price[1]}, or /cancel.`); return;
  }
  const list = /^list:(\d+):([01])$/.exec(data);
  if (list) { await send(chat, await handleCommand(`/availability ${list[1]} ${list[2] === '1' ? 'true' : 'false'}`), menu()); return; }
  if (data === 'codex:exit' || data === 'codex:new') {
    await setCodexChat(data === 'codex:new', data === 'codex:new');
    await send(chat, data === 'codex:new' ? 'New Codex session ready. Send a request.' : 'Codex chat closed.', menu()); return;
  }
  const run = /^run:([a-f0-9]{12})$/.exec(data);
  if (run) {
    await send(chat, 'Starting Codex task…');
    void runCodex(run[1], message => send(chat, message, menu())).catch(async () => {
      try { await send(chat, 'Codex request could not start. Send it again.', menu()); } catch {}
    });
    return;
  }
  const cancel = /^cancel:([a-f0-9]{12})$/.exec(data);
  if (cancel) { await cancelCodex(cancel[1]); await send(chat, 'Task cancelled.', menu()); }
}

export async function pollTelegram() {
  const { token, admin, user } = config();
  if (!token || !admin || !user) return;
  const state = await db.workerState.findUnique({ where: { id: 'telegram-offset' } });
  let offset = Number(state?.value || 0);
  const updates = await telegram('getUpdates', { offset, timeout: 0, allowed_updates: ['message', 'callback_query'] }) as TelegramUpdate[];
  for (const update of updates) {
    const message = update.message;
    const query = update.callback_query;
    try {
      if (query) {
        await telegram('answerCallbackQuery', { callback_query_id: query.id }).catch(() => {});
        if (String(query.message?.chat.id) === admin && String(query.from.id) === user && query.data) await callback(admin, query.data);
      } else if (message?.text && String(message.chat.id) === admin && String(message.from?.id) === user) {
        await dispatch(admin, message.text);
      }
    } catch {
      await send(admin, 'Action failed. Check the local worker configuration and try again.', menu()).catch(() => {});
    }
    offset = update.update_id + 1;
    await db.workerState.upsert({ where: { id: 'telegram-offset' }, create: { id: 'telegram-offset', value: String(offset) }, update: { value: String(offset) } });
  }
}
