import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { test } from 'node:test';
import { monitoringOptions } from '../lib/observability/sentry';
import { sanitize } from '../lib/observability/sanitize';

const load = createRequire(import.meta.url);
const marker = load.resolve('server-only');
load.cache[marker] = Object.assign(new Module(marker), { exports: {}, loaded: true });
const { log } = load('../lib/observability/logger') as typeof import('../lib/observability/logger');
const dsn = 'https://0123456789abcdef0123456789abcdef@example.invalid/1';

test('JSON lines use the requested console severity and a closed metadata schema', t => {
  process.env.LOG_LEVEL = 'debug';
  const correlationId = crypto.randomUUID();
  const input = { correlationId, durationMs: 4.7, extra: { password: 'private' } };
  for (const level of ['debug', 'info', 'warn', 'error'] as const) {
    const output = t.mock.method(console, level, () => {});
    log(level, 'database.request_failed', input);
    const calls = output.mock.calls;
    assert.equal(calls.length, 1);
    assert.equal(calls[0].arguments.length, 1);
    const line = calls[0].arguments[0];
    assert.doesNotMatch(line, /[\r\n]/);
    const entry = JSON.parse(line);
    assert.deepEqual(entry, {
      timestamp: new Date(entry.timestamp).toISOString(), level, event: 'database.request_failed',
      correlationId, durationMs: 5,
    });
  }
  assert.deepEqual(sanitize(JSON.parse('{"visibility":{"token":"private"},"correlationId":"private","durationMs":[3]}')), {});
});

test('threshold, invalid events and failed log writes cannot break callers', t => {
  process.env.LOG_LEVEL = 'warn';
  const output = t.mock.method(console, 'info', () => {});
  log('info', 'painting.created');
  assert.equal(output.mock.callCount(), 0);
  const broken = t.mock.method(console, 'warn', () => { throw new Error('closed stream'); });
  log('warn', JSON.parse('"private"'));
  assert.equal(broken.mock.callCount(), 0);
  log('warn', 'storage.cleanup_pending');
  assert.equal(broken.mock.callCount(), 1);
});

test('monitoring requires both a public ingestion DSN and an explicit environment', () => {
  assert.equal(monitoringOptions(), undefined);
  assert.equal(monitoringOptions(dsn), undefined);
  assert.equal(monitoringOptions(dsn, 'other'), undefined);
  assert.equal(monitoringOptions('https://key:secret@example.invalid/1', 'production'), undefined);
  for (const env of ['development', 'preview', 'production']) {
    const options = monitoringOptions(dsn, env);
    assert.equal(options?.environment, env);
    assert.equal(options?.defaultIntegrations, false);
    assert.equal(options?.tracesSampleRate, undefined);
  }
});

test('only approved metadata and generated chunk coordinates survive beforeSend', async () => {
  const beforeSend = monitoringOptions(dsn, 'preview')!.beforeSend!;
  const file = 'https://private/_next/static/chunks/123456789abcd.js?token=private';
  const debugId = crypto.randomUUID();
  const event = {
    debug_meta: { images: [
      { type: 'sourcemap' as const, code_file: file, debug_id: debugId },
      { type: 'sourcemap' as const, code_file: 'private', debug_id: debugId },
    ] },
    type: undefined, message: 'private', request: { url: 'private', data: 'private' },
    user: { email: 'private' }, extra: { nested: { token: 'private' } },
    breadcrumbs: [{ message: 'private' }], tags: { operation: 'image.upload_failed', correlationId: 'private' },
    exception: { values: [{ type: 'private', value: 'private', stacktrace: { frames: [
      { filename: file, lineno: 4,
        function: 'private', vars: { password: 'private' }, context_line: 'private' },
      { filename: '/private/storage.webp' },
    ] } }] },
  };
  const cleaned = await beforeSend(event, {});
  assert.deepEqual(cleaned?.debug_meta?.images, [
    { type: 'sourcemap', code_file: '~/_next/static/chunks/123456789abcd.js', debug_id: debugId },
  ]);
  assert.doesNotMatch(JSON.stringify(cleaned), /private/);
  assert.deepEqual(cleaned?.exception?.values?.[0].stacktrace?.frames?.map(f => f.filename),
    ['~/_next/static/chunks/123456789abcd.js', '<redacted>']);
  assert.equal(await beforeSend(event, { attachments: [{ filename: 'private', data: 'private' }] }), null);
  assert.equal(await beforeSend({ ...event, tags: {} }, {}), null);
});

test('real SDK sends only sanitized errors to an in-memory transport and tolerates capture failure', async t => {
  const sdk = load('@sentry/nextjs') as typeof import('@sentry/nextjs');
  const envelopes: string[] = [];
  const client = sdk.init({
    ...monitoringOptions(dsn, 'preview'), enableOpenTelemetrySetup: false,
    transport: () => ({
      async send(envelope: unknown) { envelopes.push(JSON.stringify(envelope)); return {}; },
      async flush() { return true; },
    }),
  });
  assert.ok(client);
  t.after(async () => { await client.close(); });
  process.env.SENTRY_DSN = dsn;
  const { report } = load('../lib/observability/report') as typeof import('../lib/observability/report');
  const output = t.mock.method(console, 'error', () => {});
  const cause = new Error('PRIVATE postgres://PRIVATE?token=PRIVATE');
  sdk.withScope(scope => {
    scope.setUser({ email: 'PRIVATE' });
    scope.setExtra('request', { headers: { authorization: 'PRIVATE' } });
    report('auth.provider_failed', cause);
  });
  await client.flush(1000);
  assert.equal(envelopes.length, 1);
  assert.doesNotMatch(envelopes[0], /PRIVATE/);
  assert.match(envelopes[0], /auth\.provider_failed/);
  const entry = JSON.parse(output.mock.calls[0].arguments[0]);
  assert.ok(entry.correlationId && envelopes[0].includes(entry.correlationId));
  t.mock.method(client, 'captureException', () => { throw new Error('telemetry unavailable'); });
  assert.doesNotThrow(() => report('database.request_failed'));
});
