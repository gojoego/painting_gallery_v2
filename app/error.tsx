'use client';

import { useEffect } from 'react';
import { reportClientError } from '@/lib/observability/client';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => reportClientError(error), [error]);
  return (
    <section className="page-section">
      <h1>A brief pause.</h1>
      <p>We couldn’t load this page. Please try again.</p>
      <button className="text-link" onClick={reset}>Try again ↗</button>
    </section>
  );
}
