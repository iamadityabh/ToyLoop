import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { db } from '../db';

const key = 'telegram-codex';
type State = { active?: boolean; session?: string; pending?: { nonce: string; prompt: string } };
let running: ChildProcessWithoutNullStreams | null = null;
let reserved = false;

export const codexEnabled = () => process.env.CODEX_TELEGRAM_ENABLED === 'true';
async function read(): Promise<State> {
  const row = await db.workerState.findUnique({ where: { id: key } });
  try { return row ? JSON.parse(row.value) as State : {}; } catch { return {}; }
}
async function write(state: State) {
  const value = JSON.stringify(state);
  await db.workerState.upsert({ where: { id: key }, create: { id: key, value }, update: { value } });
}
export async function codexChatActive() { return codexEnabled() && Boolean((await read()).active); }
export async function setCodexChat(active: boolean, fresh = false) {
  const state = await read();
  if (fresh && (running || reserved)) throw new Error('A Codex task is already running.');
  await write({ ...(fresh ? {} : state), active, pending: undefined });
}
export async function prepareCodex(prompt: string) {
  if (!codexEnabled()) throw new Error('Codex chat is disabled.');
  if (running || reserved) throw new Error('A Codex task is already running.');
  const state = await read();
  const nonce = randomBytes(6).toString('hex');
  await write({ ...state, active: true, pending: { nonce, prompt: prompt.slice(0, 3000) } });
  return nonce;
}
export async function cancelCodex(nonce: string) {
  const state = await read();
  if (state.pending?.nonce === nonce) await write({ ...state, pending: undefined });
}
function redact(text: string) {
  let result = text;
  for (const [name, value] of Object.entries(process.env)) {
    if (value && value.length >= 4 && /KEY|TOKEN|PASSWORD|SECRET/i.test(name)) result = result.split(value).join('[redacted]');
  }
  return result.replace(/\b(?:sk-|gsk_|xai-)[A-Za-z0-9_-]{12,}\b/g, '[redacted]')
    .replace(/\b\d{6,12}:[A-Za-z0-9_-]{20,}\b/g, '[redacted]');
}
export function stopCodex() { running?.kill(); }

export async function runCodex(nonce: string, send: (text: string) => Promise<void>) {
  if (!codexEnabled() || running || reserved) throw new Error('Codex is disabled or busy.');
  reserved = true;
  try { await runCodexTask(nonce, send); } finally { reserved = false; }
}
async function runCodexTask(nonce: string, send: (text: string) => Promise<void>) {
  const state = await read();
  if (!state.pending || state.pending.nonce !== nonce) throw new Error('This request expired. Send it again.');
  const prompt = state.pending.prompt;
  const session = state.session && /^[a-f0-9-]{36}$/i.test(state.session) ? state.session : undefined;
  await write({ ...state, pending: undefined });
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const name of Object.keys(env)) {
    if (/KEY|TOKEN|PASSWORD|SECRET|DATABASE_URL/i.test(name)) delete env[name];
  }
  const args = ['-a', 'never', '-s', 'workspace-write', '-C', process.cwd(), 'exec',
    ...(session ? ['resume', '--json', session, '-'] : ['--json', '--skip-git-repo-check', '-'])];
  const executable = process.env.CODEX_CLI_PATH || (process.platform === 'win32' ? 'codex.exe' : 'codex');
  let threadId = session;
  let answer = '';
  let buffer = '';
  let timedOut = false;
  const child = spawn(executable, args, { cwd: process.cwd(), env, windowsHide: true, shell: false });
  running = child;
  const timeout = setTimeout(() => { timedOut = true; child.kill(); }, 600000);
  const consume = (line: string) => {
    try {
      const event = JSON.parse(line) as { type?: string; thread_id?: string; item?: { type?: string; text?: string } };
      if (event.type === 'thread.started' && event.thread_id) threadId = event.thread_id;
      if (event.type === 'item.completed' && event.item?.type === 'agent_message' && event.item.text) answer = event.item.text;
    } catch { /* Ignore non-JSON diagnostic output. */ }
  };
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) consume(line);
    if (buffer.length > 1000000) buffer = '';
  });
  child.stderr.on('data', () => {});
  child.stdin.on('error', () => {});
  child.stdin.end('Work only in the ToyLoop project. Never read or disclose .env files, credentials or tokens. Do not publish, deploy, or send messages externally.\n\n' + prompt);
  try {
    const code = await new Promise<number | null>((resolve, reject) => {
      child.once('error', reject);
      child.once('close', resolve);
    });
    if (buffer) consume(buffer);
    if (code !== 0) {
      await send(timedOut ? 'Codex task timed out.' : 'Codex could not complete the task. Check the local worker and Codex CLI login/sandbox.');
      return;
    }
    const latest = await read();
    await write({ ...latest, session: threadId });
    await send(redact(answer || 'Codex finished without a text response.').slice(0, 3900));
  } catch {
    await send('Codex could not start. Check CODEX_CLI_PATH and local Codex login.');
  } finally {
    clearTimeout(timeout);
    running = null;
  }
}
