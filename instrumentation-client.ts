import { reportClientError } from './lib/observability/client';

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  window.addEventListener('error', event => reportClientError(event.error));
  window.addEventListener('unhandledrejection', event => reportClientError(event.reason));
}
