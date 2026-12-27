import { createHash } from 'node:crypto';
import { db } from '../db';

function redact(value: string) {
  return value
    .replace(/(Bearer\s+)[^\s,;]+/gi, '$1[redacted]')
    .replace(/\b\d{6,12}:[A-Za-z0-9_-]{20,}\b/g, '[redacted]')
    .replace(/\b(?:xai-|sk-)[A-Za-z0-9_-]{12,}\b/gi, '[redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted]')
    .replace(/([?&](?:token|key|secret|password)=)[^&\s]+/gi, '$1[redacted]');
}

export async function queueAlert(kind: string, referenceId: number, fingerprint: string) {
  const cutoff = new Date(Date.now() - 15 * 60_000);
  const existing = await db.alert.findUnique({ where: { fingerprint } });
  if (existing && (existing.status === 'PENDING' || (existing.lastSentAt && existing.lastSentAt > cutoff))) return;
  await db.$transaction(async tx => {
    const alert = await tx.alert.upsert({ where: { fingerprint }, create: { kind, referenceId, fingerprint }, update: { kind, referenceId, status: 'PENDING' } });
    await tx.job.create({ data: { type: 'SEND_TELEGRAM_ALERT', payload: JSON.stringify({ alertId: alert.id }) } });
  });
}

export async function reportError(input: { message: string; route: string; source: string; severity?: string }) {
  const message = redact(input.message).slice(0, 1000);
  const route = redact(input.route.split('?')[0]).slice(0, 200);
  const source = input.source.slice(0, 50);
  const fingerprint = createHash('sha256').update(JSON.stringify([source, route, message.replace(/\b\d+\b/g, '#')])).digest('hex');
  const event = await db.errorEvent.upsert({ where: { fingerprint }, create: { fingerprint, message, route, source, severity: input.severity ?? 'ERROR' }, update: { occurrenceCount: { increment: 1 }, lastSeenAt: new Date() } });
  await queueAlert('ERROR', event.id, `error:${fingerprint}`);
  return { id: event.id, occurrenceCount: event.occurrenceCount };
}
