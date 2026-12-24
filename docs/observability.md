# Monitoring and incident response

## Signals

The application writes one JSON object per server log call to the corresponding
console method. Set LOG_LEVEL to debug, info, warn or error. Development
defaults to debug and other environments to info. A threshold affects the
console only. Successful public reads produce no application log.

```json
{"timestamp":"2026-01-01T00:00:00.000Z","level":"info","event":"painting.updated","visibility":"published","durationMs":42}
```

In `lib/observability/`, `events.ts` defines the vocabulary and `sanitize.ts`
selects safe fields. `logger.ts` writes JSON. `report.ts` pairs a server error
log with optional Sentry capture using a fresh random correlationId. Both
modules are server-only. `client.ts` handles browser errors and `sentry.ts`
sets policy for both runtimes. Node instrumentation owns uncaught request
errors. Browser instrumentation and React boundaries report client exceptions,
skipping server digests. There are no Edge handlers to instrument.

Use domain.action names. A painting.updated event gives the resulting visibility
and time spent on the database update, including result conversion. A
painting.deleted event confirms database deletion only. Check storage.cleanup_pending
or storage.cleanup_completed separately. Revision conflicts and input rejection
are expected outcomes. A failed decode can indicate corrupt input, so
image.processing_failed is a warning. Avoid alerts for individual validation
or access failures.

## Optional Sentry setup

Obtain approval before creating resources, changing settings or transmitting
events. Use an approved Next.js project, limit membership, enable IP stripping
and server-side scrubbing, and restrict allowed browser origins. Browser
ingestion exposes network metadata such as the connecting IP to the receiver.
Review retention, quotas, region and access policies for both host logs and
Sentry. Keep the shortest practical retention and review access regularly.

| Scope | Variables | Purpose |
| --- | --- | --- |
| Server runtime | SENTRY_DSN, SENTRY_ENVIRONMENT | Node errors |
| Browser build | NEXT_PUBLIC_SENTRY_DSN, NEXT_PUBLIC_SENTRY_ENVIRONMENT | Browser errors |
| Trusted build only | SENTRY_AUTH_TOKEN, SENTRY_ORG, SENTRY_PROJECT | Optional private source-map upload |

Use the HTTPS project DSN with a public ingestion key. Each runtime requires
both its DSN and an explicit environment of development, preview or production.
Set matching labels per deployment and isolate development and preview from
production. Leave DSNs unset for tests and ordinary local work. Public values
are compiled into JavaScript and require a rebuild. Never put an auth token in
a DSN or public setting.

For Vercel, scope settings per environment and use Runtime Logs filtered by
deployment, time and event. For Docker, the only optional monitoring build
arguments are the two NEXT_PUBLIC values. Supply server settings at runtime.
Use docker logs or fly logs for the relevant container or Machine. See
[Fly.io procedures](fly-deployment.md). Health checks cover process availability,
not monitoring delivery or backend health.

The Next build wrapper runs only with all three private upload settings.
Use a trusted, ephemeral build job with least-privilege upload credentials,
masked secrets, tracing disabled and no untrusted PR code. Keep the token
out of runtime settings, build arguments, container layers, caches and logs.
Skip upload on hosts without build-only secret isolation. The current Docker
build skips upload. Review source contents before authorizing transfer.
Check that client maps are deleted after upload and unavailable over HTTP.
Only recognized build chunks retain file coordinates and matching debug IDs.
Verify symbolication against the exact build after enabling uploads.

Automatic integrations, replay, profiling, tracing, console forwarding and
Sentry Logs are off. Reports use fixed operation labels and omit original
messages, source text, request data, users, breadcrumbs and arbitrary context.
Never add credentials, headers, codes, identities, object paths, payment
details, forms or provider payloads. Framework and infrastructure logs have
their own policies. Delivery is best effort. Browser blockers, shutdown and
serverless suspension may lose events. Correlation IDs group reports and
individual cleanup attempts, not entire sessions or subsequent retries.

## Verification and alerts

Run `node --import tsx --test tests/observability.test.ts` for an offline
SDK envelope check. For approved live verification, use an isolated development
build with synthetic data and a development project. In a disposable browser
session throw `new Error("synthetic monitoring check")` from a setTimeout
callback in DevTools. Verify one application.client_failed event in development.
For Node, temporarily invoke report('application.request_failed') in a local
development-only run after initialization, verify the matching log and event
ID tag correlationId, then remove the call. Never ship a trigger. Inspect
the event fields, environment and stack before enabling production reporting.

Alert on new or regressed production issues, repeated auth or database failures,
and sustained storage failures. Review pending cleanup and uncertain writes
in host logs even if Sentry is quiet. Tune thresholds to normal traffic and
route alerts only to authorized maintainers.

## Incident response

1. Confirm impact using health checks, recent errors and failure frequency.
2. Record the environment, deployment revision, timestamp and operation.
3. Search Sentry by operation and correlationId and the host logs by the
   same ID. For browser errors use time, environment and stack. Share only
   sanitized evidence.
4. Determine whether the database committed. Inspect current revisions,
   attachment references and lifecycle receipts through authorized tools.
   A timeout alone proves neither failure nor success.
5. Pause conflicting writes if needed. Preserve uncertain objects. Retry
   confirmed deletion cleanup through the artist dashboard. Never recreate
   deleted rows or manually remove possibly referenced media. Follow the
   [compatible rollback procedure](../README.md#prepare-the-rollback-build-before-release)
   if needed. Verify recovery and monitor for recurrence.
6. Document the cause, add a synthetic regression and review alerts.
