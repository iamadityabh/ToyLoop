'use client';
import { useEffect } from 'react';
import { reportBrowserError } from '@/components/report-error';

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { reportBrowserError(error.message); }, [error]);
  return <html lang="en"><body><main><h1>Something went wrong</h1>
    <button onClick={reset}>Try again</button>
  </main></body></html>;
}
