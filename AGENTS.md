
# AGENTS.md

## Project purpose

This repository contains an original-painting gallery and protected
artist-management application for an independent artist.

The application is designed for a single artist selling original paintings
with local pickup.

Preserve the separation between the public gallery and the protected artist
interface. Authentication, row-level security, private media, and artwork
visibility are core product requirements.

## Technology stack

- Next.js App Router
- React and TypeScript
- Tailwind CSS and shadcn/ui
- Neon PostgreSQL
- Neon Auth (Managed Better Auth)
- Neon Data API
- Private Neon Object Storage (S3-compatible)
- Sharp image processing
- Vercel deployment

Do not introduce alternative authentication, database, or storage services
without explicit approval.

## Before changing code

1. Read `README.md` and `VALIDATION.md`, if present.
2. Inspect the relevant database migrations and RLS policies.
3. Review existing tests before changing behavior.
4. Check the working tree and preserve unrelated changes.
5. Follow documentation for the installed framework and SDK versions.
6. Prefer existing project patterns before introducing new abstractions.

## Application architecture

The public gallery and protected artist portal are part of the same
Next.js application.

Existing backend integrations:

- `lib/auth/server.ts`: Neon Auth initialization.
- `lib/db.ts`: public, authenticated, and artist-authorized database access.
- `lib/storage.ts`: server-side object storage operations.
- `lib/gallery.ts`: published painting queries.
- `lib/painting.ts`: painting validation and display helpers.
- `app/admin/actions.ts`: authorized artist mutations.
- `app/artwork/[id]/route.ts`: authorized image retrieval.
- `neon/migrations/`: version-controlled database schema.
- `neon/tests/`: database authorization tests.
- `neon.ts`: Neon service configuration.

Reuse these integrations rather than duplicating their responsibilities.

## Current product scope

The application supports:

- Public gallery and artwork-detail pages.
- Artist authentication and administration.
- Painting creation and editing.
- Secure image upload and processing.
- Draft, published, and hidden visibility.
- Available and sold status.
- Local pickup.

Do not add payments, shipping, public registration, customer accounts,
or inquiry collection unless explicitly requested.

## Artist portal enhancements

Hercules and other coding agents may be used to improve the artist
administration experience.

Prioritize:

- A visual artwork dashboard with image thumbnails.
- Clear painting visibility and availability indicators.
- Search and filtering.
- Intuitive painting creation and editing.
- Image upload previews and feedback.
- Accessible forms and meaningful validation messages.
- Responsive desktop and mobile layouts.
- Clear loading, empty, error, and success states.

The artist portal should be straightforward for a nontechnical user.

Preserve existing public gallery functionality and its visual identity
unless explicitly requested otherwise.

Do not replace the existing backend, introduce a second authentication
system, or create a separate database solely to support UI improvements.

Do not introduce new external services or paid dependencies without
explicit approval.

## Security requirements

- Never expose Neon database credentials, authentication secrets, or
  object storage credentials to the browser.
- Never commit credentials, tokens, passwords, or real customer data.
- Never use production credentials for local or preview development.
- Never weaken PostgreSQL row-level security.
- Never make the `paintings` object storage bucket public.
- Every administrative page and mutation must enforce artist authorization.
- Successful authentication alone does not grant artist access.
- Do not enable public registration.
- Preserve private access for draft, hidden, unattached, and replaced images.
- Maintain server-side validation even when client-side validation exists.
- Authentication configuration must fail securely when required secrets
  are missing.
- Do not use route redirects, proxy logic, or hidden UI elements as the
  sole authorization boundary.

Public artwork access must be enforced through the published-row policy
and the server-side artwork image route.

## Artist account security

- Preserve both independent artist accounts. Password changes require
  requireArtist(), the current password, and Neon Auth. Never store
  credentials in the shared artist profile, logs, action results or drafts.
- Keep email recovery limited to reset-purpose OTP for existing accounts.
  Preserve generic request feedback, provider limits and fixed redirects.
  Verify delivery and revocation only with disposable development accounts.
- Read README.md before changing session enforcement. The 30-minute
  browser sign-out protects unattended devices. Keep it restricted to
  authorized studio pages. Strict server-side idle and absolute deadlines
  are deferred. Include authenticated artwork and direct Data API
  requests in any design. Never equate cached session TTL with authorization.
- Obtain approval before persistent tracking, applying migrations or
  changing managed Auth settings. Do not modify Neon-managed tables.
- Preserve dirty-state warnings and recoverable edits without intercepting
  required authentication redirects or persisting files in the browser.

## Artist Privacy and Personal Information

The application must remain artist-independent.

- Never commit the artist's real name, email address,
  account ID, personal contact information, or domain.
- Use fictional names and synthetic test data.
- Use generic infrastructure and deployment resource names.
- Store artist-specific content in the database and
  private deployment configuration.
- Do not include personal identifiers in commit messages,
  pull requests, documentation, test fixtures, or logs.
- Report discovered personal identifiers without
  unnecessarily reproducing them.

## Artwork rules

- Visibility and availability are independent.
- Sold artwork may remain published.
- Draft and hidden artwork must not be publicly retrievable.
- Publishing requires an attached image and valid positive dimensions.
- Dimensions must not exceed 10,000 inches.
- Missing titles display publicly as `Untitled`.
- Empty optional fields are omitted publicly.
- Prices are stored as integer USD cents.
- Do not use floating-point multiplication to convert prices.

## Image rules

Accept only JPEG, PNG, and WebP input. Picker and drop must share one
selection path. Limit browser originals to 20 MiB and 40 million pixels.
Pass files up to 4 MiB unchanged. Prepare larger files locally with bounded
high-quality encoding, preserving orientation, aspect ratio and alpha.
Cancel stale work, block saves during preparation or rejection, and retain
the prepared file across recoverable failures. Follow the desktop and
mobile checks in README.md and run the painting form smoke test.

Treat prepared files as untrusted. Independently enforce the 4 MiB upload
limit and Sharp checks server-side. Keep the 4,400,000-byte request limit
and verify multipart overhead when changing fields.

Images must remain:

- Limited to 40 megapixels when decoded.
- Correctly oriented.
- Resized within 2400 × 2400 without cropping.
- Stripped of metadata.
- Encoded as WebP.
- Stored under unique paths in the private bucket.

Artwork images must be served through the existing authorized image route.

Do not delete the previous image until the database references its
replacement.

Attempt to remove new uploads when the corresponding database operation
definitively fails.

When the outcome of a database operation is uncertain, reconcile the
stored image reference before cleanup. Do not delete an image that may
still be referenced.

## Database changes

Create a new timestamped migration under `neon/migrations/` for schema
or policy changes.

Do not modify or rename an already-applied migration unless explicitly
instructed.

Keep migrations transactional where possible and avoid changing unrelated
resources.

Update the SQL policy tests whenever authorization behavior changes.

Do not apply migrations to production automatically.

### Neon Data API verification

After a migration changes exposed schemas, tables, columns or functions,
refresh the Data API schema cache on the branch that received the migration.

1. Open the project in Neon Console and select **Postgres database → Data API**.
2. Confirm the affected branch and database, then use the schema cache refresh
   control and wait for completion.
3. Use that branch's Data API endpoint with the appropriate application role
   to query changed columns or call changed functions with safe test inputs.
   Verify the response and permissions. SQL success alone is insufficient.

Apply and verify required production migrations before releasing dependent
application changes. Never automate production database changes without approval.

Neon-managed authentication schemas must not be modified directly unless
explicitly required and supported by Neon.

## Environment separation

Use the Neon development branch for local development and preview testing.

Production must use its own Neon branch and environment configuration.

GitHub Actions build checks should not require live database credentials.

Any build-only placeholder configuration must remain isolated to CI and
must never become an application authentication fallback.

## Engineering practices

- Preserve strict TypeScript typing.
- Prefer existing shared UI components.
- Keep client components as small as practical.
- Perform privileged operations in server-side code.
- Preserve accessibility and responsive behavior.
- Do not add speculative dependencies or configuration.
- Do not substitute demonstration content when configuration is missing.
- Make focused changes and avoid unrelated refactoring.
- Keep the implementation appropriate for a single-artist application.
- Avoid unnecessary architectural complexity.

## Agent workflow

Before implementation:

1. Understand the requested feature and its acceptance criteria.
2. Identify the existing files and components involved.
3. Preserve existing functionality and security guarantees.

During implementation:

1. Make focused, reviewable changes.
2. Reuse existing validation and backend integrations.
3. Avoid unrelated redesigns or dependency upgrades.

After implementation:

1. Run the applicable verification commands.
2. Review the resulting diff.
3. Report what changed, test results, and any remaining limitations.
4. Do not merge, deploy, or modify production resources without approval.

## Verification

After application changes, run:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

For database or authorization changes, run the policy tests against
the Neon development branch.

From the project root:

```bash
neon psql development
```

Within PostgreSQL:

```sql
\set ON_ERROR_STOP on
\i neon/tests/rls.sql
```

When changing authentication, artwork visibility, or image handling,
also verify:

- Unauthenticated access to admin routes is blocked.
- Authorized artist access works.
- Non-artist mutations are blocked.
- Draft and hidden artwork cannot be retrieved publicly.
- Published artwork and images remain accessible.
- Image replacement preserves valid database references.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Artwork management invariants

- Keep photo_path authoritative and secondary_paths ordered. Allow six photos
  total, one upload per save. Promote, reorder and remove in one revision-checked
  write. Resolve only currently attached photo_ids through the artwork route.
- Keep the single-use painting and object registries. Never recycle identifiers.
  Require explicit deletion confirmation and a matching revision. Confirm the
  delete or matching receipt before storage cleanup. Preserve uncertain objects.
- Show at most three published featured works in gallery order, including sold
  works. Fall back to published order. Keep collection membership optional and
  unassign on collection deletion. Hide collections without published works.
- Reorder the complete published snapshot through reorder_gallery. Preserve the
  revision check, newest publication first and independent dashboard sorting.
- Follow README's database-first release and rollback procedure. Apply only
  approved pending migrations 202612200001 through 202612200005 in order,
  refresh the target Data API cache and verify API permissions before release.
  Drain legacy writers and retain schema and media on application rollback.
  Run development RLS, dashboard and painting smoke tests plus the manual
  multi-photo, deletion, collection, featured and competing-edit checks.
