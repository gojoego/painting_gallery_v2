import 'server-only';
import { captureException, getClient } from '@sentry/nextjs';
import { log } from './logger';
import type { EventName } from './events';

// Use only for handled failures. Uncaught exceptions belong to onRequestError.
export function report(operation: EventName, cause?: unknown, correlationId = crypto.randomUUID()) {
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
