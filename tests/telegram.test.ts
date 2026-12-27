import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

let dir: string;
let db: typeof import('../lib/db').db;
let bot: typeof import('../lib/telegram/bot');
let updates: unknown[] = [];
let calls: { method: string; body: Record<string, unknown> }[] = [];
const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'toyloop-telegram-'));
  const file = path.join(dir, 'test.db');
  const sqlite = new Database(file);
  sqlite.exec(await readFile('prisma/migrations/20261227000000_init/migration.sql', 'utf8'));
  sqlite.close();
  process.env.DATABASE_URL = 'file:' + file.replace(/\\/g, '/');
  process.env.TELEGRAM_BOT_TOKEN = 'test-token';
  process.env.TELEGRAM_ADMIN_CHAT_ID = '123';
  process.env.TELEGRAM_ADMIN_USER_ID = '123';
  process.env.CODEX_TELEGRAM_ENABLED = 'true';
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    assert.ok(url.startsWith('https://api.telegram.org/bottest-token/'));
    const method = url.split('/').at(-1)!;
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    calls.push({ method, body });
    return Response.json({ ok: true, result: method === 'getUpdates' ? updates : true });
  };
  ({ db } = await import('../lib/db'));
  bot = await import('../lib/telegram/bot');
});
after(async () => {
  globalThis.fetch = originalFetch;
  if (db) await db.$disconnect();
  process.env = originalEnv;
  if (dir) await rm(dir, { recursive: true, force: true });
});
async function poll(update: object) {
  calls = [];
  updates = [update];
  await bot.pollTelegram();
}
test('menu buttons, issue resolution and authorization work', async () => {
  const issue = await db.feedback.create({ data: { title: 'Broken toy', message: 'The wheel arrived broken.' } });
  await poll({ update_id: 1, message: { chat: { id: 123 }, from: { id: 123 }, text: '/start' } });
  const menu = calls.find(c => c.method === 'sendMessage')?.body.reply_markup as { inline_keyboard: unknown[][] };
  assert.equal(menu.inline_keyboard.length, 5);
  await poll({ update_id: 2, callback_query: { id: 'a', from: { id: 999 }, message: { chat: { id: 123 } }, data: 'resolve:' + issue.id } });
  assert.equal((await db.feedback.findUniqueOrThrow({ where: { id: issue.id } })).status, 'OPEN');
  await poll({ update_id: 3, message: { chat: { id: 123 }, from: { id: 123 }, text: '/resolve' } });
  assert.ok(calls.some(c => c.method === 'sendMessage' && c.body.reply_markup));
  await poll({ update_id: 4, callback_query: { id: 'b', from: { id: 123 }, message: { chat: { id: 123 } }, data: 'resolve:' + issue.id } });
  assert.equal((await db.feedback.findUniqueOrThrow({ where: { id: issue.id } })).status, 'RESOLVED');
});
test('Codex chat requires an explicit run button', async () => {
  await poll({ update_id: 5, message: { chat: { id: 123 }, from: { id: 123 }, text: '/codex' } });
  await poll({ update_id: 6, message: { chat: { id: 123 }, from: { id: 123 }, text: 'Explain the catalog' } });
  const markup = calls.find(c => c.method === 'sendMessage')?.body.reply_markup as { inline_keyboard: { callback_data: string }[][] };
  assert.match(markup.inline_keyboard[0][0].callback_data, /^run:[a-f0-9]{12}$/);
  assert.ok((await db.workerState.findUniqueOrThrow({ where: { id: 'telegram-codex' } })).value.includes('Explain the catalog'));
});
