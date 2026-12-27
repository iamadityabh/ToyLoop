import { config } from 'dotenv';
config({ path: '.env.local' });
config();

async function main() {
  const { db } = await import('../lib/db');
  const { analyzeFeedback } = await import('../lib/ai/analyze');
  const { pollTelegram, sendAlert } = await import('../lib/telegram/bot');
  let stopping = false;
  process.on('SIGINT', () => { stopping = true; });
  process.on('SIGTERM', () => { stopping = true; });
  const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
  let lastPoll = 0;
  console.log('ToyLoop worker started');
  if (process.env.TELEGRAM_BOT_TOKEN && (!process.env.TELEGRAM_ADMIN_CHAT_ID || !process.env.TELEGRAM_ADMIN_USER_ID)) {
    console.warn('Telegram commands require both TELEGRAM_ADMIN_CHAT_ID and TELEGRAM_ADMIN_USER_ID.');
  }
  while (!stopping) {
    try {
      await db.workerState.upsert({ where: { id: 'heartbeat' }, create: { id: 'heartbeat', value: new Date().toISOString() }, update: { value: new Date().toISOString() } });
      await db.job.updateMany({ where: { status: 'RUNNING', lockedAt: { lt: new Date(Date.now() - 120000) } }, data: { status: 'PENDING', lockedAt: null } });
      const job = await db.job.findFirst({ where: { status: 'PENDING', runAfter: { lte: new Date() } }, orderBy: { id: 'asc' } });
      if (job) {
        const claimed = await db.job.updateMany({ where: { id: job.id, status: 'PENDING' }, data: { status: 'RUNNING', lockedAt: new Date(), attempts: { increment: 1 } } });
        if (claimed.count) {
          try {
            const payload = JSON.parse(job.payload) as { feedbackId?: number; alertId?: number };
            if (job.type === 'ANALYZE_FEEDBACK' && Number.isSafeInteger(payload.feedbackId)) await analyzeFeedback(payload.feedbackId!);
            else if (job.type === 'SEND_TELEGRAM_ALERT' && Number.isSafeInteger(payload.alertId)) await sendAlert(payload.alertId!);
            else throw new Error('Unknown job or invalid payload');
            await db.job.update({ where: { id: job.id }, data: { status: 'DONE', lockedAt: null, lastError: null } });
          } catch (error) {
            const attempts = job.attempts + 1;
            const message = error instanceof Error ? error.message : 'Job failed';
            await db.job.update({ where: { id: job.id }, data: { status: attempts >= 5 ? 'FAILED' : 'PENDING', lockedAt: null, lastError: message.slice(0, 500), runAfter: new Date(Date.now() + Math.min(60000, 1000 * 2 ** attempts)) } });
            if (attempts >= 5 && job.type === 'SEND_TELEGRAM_ALERT') {
              const payload = JSON.parse(job.payload) as { alertId?: number };
              if (Number.isSafeInteger(payload.alertId)) await db.alert.updateMany({ where: { id: payload.alertId, status: 'PENDING' }, data: { status: 'FAILED' } });
            }
            console.warn('Job failed:', job.id, message);
          }
        }
      }
      if (Date.now() - lastPoll > 3000) {
        lastPoll = Date.now();
        try { await pollTelegram(); } catch (error) { console.warn('Telegram polling failed:', error instanceof Error ? error.message : 'unknown error'); }
      }
    } catch (error) {
      console.error('Worker iteration failed:', error instanceof Error ? error.message : 'unknown error');
    }
    await sleep(750);
  }
  await db.$disconnect();
}

main().catch(error => { console.error(error); process.exitCode = 1; });
