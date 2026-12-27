export function reportBrowserError(message: string) {
  if (typeof window === 'undefined') return;
  void fetch('/api/errors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: message.slice(0, 500) || 'Unknown browser error', route: location.pathname, source: 'frontend', severity: 'HIGH' })
  }).catch(() => {});
}
