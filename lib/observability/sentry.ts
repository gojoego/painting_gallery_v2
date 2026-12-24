import type { ErrorEvent, init } from '@sentry/nextjs';
import { isEvent } from './events';
import { sanitize } from './sanitize';

export function monitoringOptions(dsn?: string, environment?: string): Parameters<typeof init>[0] | undefined {
  if (!dsn || !/^https:\/\/[a-z0-9]+@[a-z0-9.-]+\/\d+$/i.test(dsn)) return;
  if (environment !== 'production' && environment !== 'preview' && environment !== 'development') return;
  return {
    dsn, environment, defaultIntegrations: false, sendClientReports: false,
    traceLifecycle: 'static', tracePropagationTargets: [], maxBreadcrumbs: 0,
    dataCollection: {
      userInfo: false, cookies: false, httpHeaders: false, httpBodies: [],
      urlQueryParams: false, databaseQueryData: false,
      stackFrameVariables: false, frameContextLines: 0,
    },
    beforeSendLog: () => null,
    beforeSendMetric: () => null,
    beforeSendTransaction: () => null,
    beforeSend(event, hint) {
      if (hint.attachments?.length) return null;
      return cleanEvent(event, environment);
    },
  };
}

// Rebuild rather than redact. Even exception types, functions and source lines
// can contain user input. Only keep generated chunk locations and coordinates.
function cleanEvent(event: ErrorEvent, environment: string): ErrorEvent | null {
  const operation = event.tags?.operation;
  if (!isEvent(operation)) return null;
  const id = event.tags?.correlationId;
  const { correlationId } = sanitize({ correlationId: typeof id === 'string' ? id : undefined });
  const frames = event.exception?.values?.at(-1)?.stacktrace?.frames?.slice(-25).map(frame => {
    const chunk = frame.filename?.split(/[?#]/, 1)[0].match(/\/(static|server)\/chunks\/(?:ssr\/)?(?:\[(?:externals|root-of-the-server)\]__)?[a-z0-9_-]{13}(?:\._)?\.js$/);
    return {
      filename: chunk ? (chunk[1] === 'static' ? '~/_next' : 'app:///.next') + chunk[0] : '<redacted>',
      lineno: Number.isSafeInteger(frame.lineno) ? frame.lineno : undefined,
      colno: Number.isSafeInteger(frame.colno) ? frame.colno : undefined,
    };
  });
  return {
    type: undefined, environment, level: 'error', platform: 'javascript',
    event_id: typeof event.event_id === 'string' && /^[0-9a-f]{32}$/.test(event.event_id) ? event.event_id : undefined,
    tags: { operation, ...(correlationId && { correlationId }) },
    exception: { values: [{ type: 'ApplicationError', value: operation, stacktrace: { frames } }] },
  };
}
