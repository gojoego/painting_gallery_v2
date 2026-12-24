import { monitoringOptions } from './sentry';

const options = monitoringOptions(process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT);
const client = typeof window !== "undefined" && options ? import('@sentry/nextjs').then(sdk => {
  sdk.init(options);
  return sdk;
}).catch(() => undefined) : undefined;

export function reportClientError(error: unknown) {
  // Server errors arrive at React boundaries with a digest.
  if (!client || !(error instanceof Error) || 'digest' in error) return;
  void client.then(sdk => sdk?.captureException(error, {
    tags: { operation: 'application.client_failed' },
  })).catch(() => undefined);
}
