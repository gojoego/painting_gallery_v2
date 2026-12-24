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

function generatedChunk(path?: string) {
  const file = path?.split(/[?#]/, 1)[0];
  const browser = file?.match(/\/_next\/static\/chunks\/[a-z0-9_-]{13}\.js$/);
  if (browser) return '~' + browser[0];
  const server = file?.match(/\/\.next\/server\/chunks\/(?:ssr\/)?(?:\[(?:externals|root-of-the-server)\]__)?[a-z0-9_-]{13}(?:\._)?\.js$/);
  if (server) return 'app://' + server[0];
}

// Rebuild rather than redact. Even exception types, functions and source lines
// can contain user input. Only keep generated chunk locations and coordinates.
function cleanEvent(event: ErrorEvent, environment: string): ErrorEvent | null {
  const operation = event.tags?.operation;
  if (!isEvent(operation)) return null;
  const id = event.tags?.correlationId;
  const { correlationId } = sanitize({ correlationId: typeof id === 'string' ? id : undefined });
  const locations = new Map<string, string>();
  const frames = event.exception?.values?.at(-1)?.stacktrace?.frames?.slice(-25).map(frame => {
    const filename = generatedChunk(frame.filename);
    if (filename && frame.filename) locations.set(frame.filename, filename);
    return {
      filename: filename ?? '<redacted>',
      lineno: Number.isSafeInteger(frame.lineno) ? frame.lineno : undefined,
      colno: Number.isSafeInteger(frame.colno) ? frame.colno : undefined,
    };
  });
  // Keep source-map associations only for files already present in this stack.
  const images = event.debug_meta?.images?.flatMap(image => {
    if (image.type !== 'sourcemap' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(image.debug_id)) return [];
    const file = locations.get(image.code_file);
    return file ? [{ type: image.type, code_file: file, debug_id: image.debug_id }] : [];
  });
  return {
    debug_meta: images?.length ? { images } : undefined,
    type: undefined, environment, level: 'error', platform: 'javascript',
    event_id: typeof event.event_id === 'string' && /^[0-9a-f]{32}$/.test(event.event_id) ? event.event_id : undefined,
    tags: { operation, ...(correlationId && { correlationId }) },
    exception: { values: [{ type: 'ApplicationError', value: operation, stacktrace: { frames } }] },
  };
}
