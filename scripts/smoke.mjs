import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';

const require = createRequire(import.meta.url);
const dir = mkdtempSync(path.join(tmpdir(), 'toyloop-smoke-'));
const filename = path.join(dir, 'smoke.db');
const password = randomBytes(16).toString('hex');
const env = { ...process.env, DATABASE_URL: 'file:' + filename,
  ADMIN_PASSWORD: password, SESSION_SECRET: randomBytes(32).toString('hex'),
  GROQ_API_KEY: '', TELEGRAM_BOT_TOKEN: '',
  TELEGRAM_ADMIN_CHAT_ID: '', TELEGRAM_ADMIN_USER_ID: '' };
const children = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const base = 'http://127.0.0.1:3217';
async function request(route, body, cookie, method = body ? 'POST' : 'GET') {
  return fetch(base + route, { method, headers: {
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(cookie ? { Cookie: cookie } : {})
  }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
try {
  const db = new Database(filename);
  db.exec(readFileSync('prisma/migrations/20261227000000_init/migration.sql', 'utf8'));
  db.close();
  execFileSync(process.execPath, ['--import', 'tsx', 'prisma/seed.ts'], { env, stdio: 'pipe' });
  children.push(spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', '3217'], { env, stdio: 'pipe' }));
  children.push(spawn(process.execPath, ['--import', 'tsx', 'scripts/worker.ts'], { env, stdio: 'pipe' }));
  for (const child of children) {
    child.stdout.on('data', () => {});
    child.stderr.on('data', data => process.stderr.write(data));
  }
  let ready = false;
  for (let i = 0; i < 120; i++) {
    try { if ((await request('/api/health')).ok) { ready = true; break; } } catch {}
    await delay(500);
  }
  assert.ok(ready, 'Server did not become ready');
  assert.equal((await request('/')).status, 200);
  const toys = await (await request('/api/toys')).json();
  assert.equal(toys.toys.length, 6);
  const toyId = toys.toys[0].id;
  const booking = { toyId, durationDays: 15, customerName: 'Demo Parent', customerEmail: 'demo@example.com' };
  assert.equal((await request('/api/rentals', booking)).status, 200);
  assert.equal((await request('/api/rentals', booking)).status, 409);
  const submitted = await request('/api/feedback', { toyId, title: 'Broken steering', message: 'The steering wheel arrived broken.' });
  assert.equal(submitted.status, 200);
  const id = (await submitted.json()).feedback.id;
  assert.equal((await request('/api/admin/dashboard')).status, 401);
  const login = await request('/api/admin/login', { password });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie);
  let issue;
  for (let i = 0; i < 30; i++) {
    const dashboard = await (await request('/api/admin/dashboard', undefined, cookie)).json();
    issue = dashboard.feedback.find(item => item.id === id);
    if (issue?.analysisStatus === 'COMPLETE') break;
    await delay(500);
  }
  assert.equal(issue?.category, 'DAMAGE');
  assert.equal(issue?.analysisSource, 'RULES_FALLBACK');
  assert.equal((await request('/api/admin/feedback/' + id, { status: 'RESOLVED' }, cookie, 'PATCH')).status, 200);
  assert.equal((await request('/api/admin/simulate-error', {}, cookie)).status, 200);
  console.log('Smoke test passed. Catalog, booking, auth, fallback analysis, resolution and monitoring verified.');
} finally {
  for (const child of children) child.kill();
  await delay(1000);
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
  catch { console.warn('Temporary test database remains at', dir); }
}
