import type { Instrumentation } from 'next';
import { unstable_rethrow } from 'next/navigation';
import { monitoringOptions } from './lib/observability/sentry';

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const options = monitoringOptions(process.env.SENTRY_DSN, process.env.SENTRY_ENVIRONMENT);
  if (!options) return;
  try {
    const { init } = await import('@sentry/nextjs');
    init({ ...options, enableOpenTelemetrySetup: false, includeServerName: false });
  } catch {
    // A monitoring outage must not prevent startup.
  }
}

export const onRequestError: Instrumentation.onRequestError = async error => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    unstable_rethrow(error);
    const { report } = await import('./lib/observability/report');
    report('application.request_failed', error);
    if (process.env.SENTRY_DSN) {
      const { flush } = await import('@sentry/nextjs');
      await flush(1500);
    }
  } catch {
    // Ignore framework control flow and monitoring errors in this hook.
  }
};
