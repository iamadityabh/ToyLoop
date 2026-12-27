'use client';
import { useEffect } from 'react';
import { reportBrowserError } from '@/components/report-error';

export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { reportBrowserError(error.message); }, [error]);
  return <main className="section-wrap content-page"><div className="panel form-panel">
    <h1>Something went wrong</h1><p>Please try loading this page again.</p>
    <button className="button primary" onClick={reset}>Try again</button>
  </div></main>;
}
