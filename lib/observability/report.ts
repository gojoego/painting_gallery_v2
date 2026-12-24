import 'server-only';
import { captureException, getClient } from '@sentry/nextjs';
import { log } from './logger';
import type { EventName } from './events';

export function newCorrelationId() {
  try {
    return crypto.randomUUID();
  } catch {
    return undefined;
  }
}

// Application callers report only handled failures. The framework hook owns uncaught errors.
export function report(operation: EventName, cause?: unknown, correlationId = newCorrelationId()) {
  log('error', operation, { correlationId });
  try {
    if (process.env.SENTRY_DSN && getClient()) {
      captureException(cause instanceof Error ? cause : new Error(operation), {
        tags: { operation, correlationId },
      });
    }
  } catch {
    // Monitoring is best effort, including during provider outages.
  }
}
