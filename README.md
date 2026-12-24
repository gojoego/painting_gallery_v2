# Original Painting Gallery

A production-oriented portfolio and artwork-management application for an
independent artist.

The public site displays published paintings, while a protected artist
interface supports drafting, publishing, hiding, and updating artwork.
The application prioritizes secure media access, straightforward artist
workflows, and accurate public presentation.

## Technology

- Next.js 16.5 App Router
- React 19
- TypeScript
- Tailwind CSS 4
- Neon Auth, PostgreSQL and Data API
- Private Neon Object Storage
- Sharp image processing
- Vercel deployment and optional Fly.io container
- Node test runner via tsx and Neon SQL tests

## Current scope

This milestone includes:

- Public gallery and artwork-detail pages
- Responsive portrait and landscape presentation
- Artist authentication
- Draft, published, and hidden artwork states
- Available and sold artwork states
- Painting creation and editing
- Secure image upload and processing
- PostgreSQL row-level security
- Private Storage authorization
- Unit and database-policy tests

Payments, customer accounts, and inquiry collection are intentionally outside
this milestone.

## Observability

Server operations emit structured JSON to the host console. LOG_LEVEL sets
the minimum severity. Sentry error reporting is optional and requires explicit
configuration per runtime. Builds and tests work without monitoring credentials.
See [monitoring and incident response](docs/observability.md) for setup,
privacy controls, source maps, verification and recovery.

## Local development

### Requirements

- Node.js 22.18 or newer
- Existing Neon development branch with Auth, Data API and private paintings bucket
- Docker Desktop or Docker Engine for container testing

### Development

Use only development settings locally and in previews. Populate ignored
`.env.local` from the development branch using the names below. Never
copy the production environment into the working build directory.

| Runtime setting | Purpose |
| --- | --- |
| NEON_AUTH_BASE_URL | Branch Auth endpoint |
| NEON_AUTH_COOKIE_SECRET | Strong server-only random secret, unique per environment |
| NEON_DATA_API_URL | Branch Data API endpoint |
| AWS_ENDPOINT_URL_S3 | Neon Object Storage endpoint |
| AWS_REGION | Region supplied by Neon storage |
| AWS_ACCESS_KEY_ID | Branch storage access key |
| AWS_SECRET_ACCESS_KEY | Matching secret key |

The web runtime needs no direct database URL or JWKS setting. Keep values
out of Git, build arguments, workflow logs and browser variables. Configure
the development Auth trusted origin for `http://localhost:3000`. Use an
existing Neon Auth account with its ID in `public.artist_access`. Signing
in alone gives no artist privileges. Use Neon Auth account recovery for
password resets and keep registration disabled.

```sh
npm ci
npm run dev
```

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`
before release. For SQL regression tests, run `neon psql development`,
then `\set ON_ERROR_STOP on` and `\i neon/tests/rls.sql` in psql.
Run this suite only after the [full schema sequence](#database-first-release-and-rollback).
It rolls back fixtures. Hosting changes alone require no migrations.

CI uses Node 22 and the Chrome installation on Ubuntu 24.04. To repeat the
credential-free browser checks locally, set CHROME to the browser executable
and run both scripts before verifying the two build modes.

```sh
node tests/dashboard-smoke.mjs
node tests/painting-form-smoke.mjs
npm run build
BUILD_STANDALONE=1 npm run build
test -s .next/standalone/server.js
```

Use a clean checkout without environment files for credential-free builds.
The browser harnesses simulate service calls. They exercise rendering,
selection, image preparation and recovery but cannot confirm live Auth,
Data API or storage behavior. Use the development checks below as well.

### Painting photos

Choose or drop one static JPEG, PNG, or WebP in the artist editor. Originals
can be up to 20 MiB and 40 million pixels. The browser checks the first
1 MiB for format and dimensions before decoding. Unusual headers, animation
or excessive metadata can require exporting a standard still image first.

Files up to 4 MiB are submitted unchanged. For larger originals the browser
uses EXIF orientation and an sRGB canvas, fits the whole image within
2400 × 2400 without upscaling, and tries quality settings 0.96, 0.92 and
0.88 in order. JPEG stays JPEG. PNG and WebP use WebP with alpha, or PNG
if the browser falls back to it. The editor previews the actual upload.
The original on disk is untouched. If preparation fails, choose a smaller
copy or remove the selection. A failed save retains the prepared file.

One 40-million-pixel RGBA bitmap alone can need about 153 MiB. Large
decodes run serially and release the bitmap before encoding. Browser
memory and color management vary, especially on mobile and wide-gamut
displays. Review the preview before saving.

The server independently limits each image to 4 MiB and the complete
Server Action body to 4,400,000 bytes. Sharp verifies the decoded format,
page count and pixel limit, orients, fits within 2400 × 2400, strips
metadata and encodes WebP at quality 88 before private storage.

#### Check uploads on development

Run `CHROME=/path/to/chromium node tests/painting-form-smoke.mjs` for
the local browser tests. For manual checks use only synthetic artwork
and the Neon development branch.

1. Try the keyboard picker and desktop drop zone. Drop two files, a
   folder and an unsupported file. Check recovery and focus after removal.
2. On a phone and desktop, select a rotated JPEG over 4 MiB and a
   transparent PNG. Check orientation, edges, colors and transparency.
   Change or cancel during preparation and confirm the saved photo remains.
3. Verify save is blocked during preparation. Force a validation failure,
   correct the fields and retry. Inspect the request size and reload to
   verify the new photo. Test the 4 MiB and 20 MiB boundaries.
4. Repeat the signed-out, non-artist and visibility checks above. Verify
   replaced images are private and the saved WebP contains no source metadata.

## Artist accounts and recovery

The studio uses Neon Managed Better Auth. Both authorized accounts share
artwork and profile data. Each password belongs to one Auth account.
Authentication alone never grants artist access. Keep public registration
disabled and keep the application auth handler GET-only.

### Session limits

The authorized dashboard, painting editor, collections, ordering and profile pages start a
30-minute browser inactivity clock on entry. Typing, pointer presses,
touch, input and wheel events reset it. At 28 minutes a modal shows a
two-minute countdown. Choose **Stay signed in** to restart the local
clock or **Sign out** to leave. Staying does not renew expired credentials.
Unsaved edits are lost on sign-out. No drafts are stored.

At the deadline the browser posts to `/admin/sign-out` to sign out the
current Neon session. A confirmed response releases the unsaved-edit
prompt and returns open studio tabs to sign-in. If confirmation fails,
the dialog stays open with a retry button. Treat the session as active
until confirmed. Activity times and sign-out notices are shared across
same-origin tabs using localStorage and BroadcastChannel. Blocking both
isolates the tabs. There is no background refresh or public-page timer.

This protects an unattended device while a studio page is open and
running. Sleeping or suspended tabs recheck elapsed time on return.
Closing every studio tab, disabling JavaScript, changing the device clock
or losing connectivity can prevent or delay sign-out. This is not a
server-enforced idle deadline or a 12-hour absolute session limit.
Neon controls session renewal and revocation. The Next SDK's
`sessionDataTtl` caches session data and cannot enforce an idle deadline.

Protected pages and mutations obtain an Auth token and check
`is_artist()`. Artwork retrieval uses the request token when available and
otherwise falls back to the public role. Database RLS checks publication
or artist membership. A direct Data API request bypasses application
timers and proxy code. Neon documents a [15-minute JWT lifetime](https://neon.com/docs/auth/guides/plugins/jwt).
An already-issued JWT may remain usable until expiration even after an
Auth session ends. Never promise immediate revocation of bearer tokens.

Persistent tracking is deferred. Before implementing it, verify a
provider-authenticated session identifier available to both the application
and RLS, or design an approved server-mediated access model. User identity
alone cannot distinguish two devices. A proposed design would use server
creation and activity times, bounded updates only on real user activity,
and expiry checks on every authorized path including Data API and image
reads. Never accept a browser-supplied deadline. Require approval for
tracking, schema, policy and managed Auth changes before proceeding.

### Reset or change a password

- At `/admin/login`, choose **Forgot password?**. Enter the account email,
  request a code, and enter the newest code with a matching new password.
  Use 8–128 characters. Spaces are preserved. Neon checks the code during
  reset and enforces its own password rules and rate limits. Success returns
  to the fixed sign-in page. This flow never calls sign-up or OTP sign-in.
- **Artist profile → Account security** requires the current password.
  It uses [changePassword](https://neon.com/docs/auth/guides/user-management)
  with `revokeOtherSessions: true`. The current browser should stay signed
  in with the returned session. Other devices should sign in again. The
  profile editor has a separate save operation.
- [Reset revocation](https://neon.com/docs/auth/guides/password-reset) is a
  branch setting. Existing sessions remain by default. With **Revoke
  sessions on password reset** enabled, Neon revokes existing sessions
  during the reset. Verify the setting separately per branch and obtain
  approval before changing it. No setting is changed by this application.
- For a lockout, use the account's own inbox. If it is inaccessible, an
  authorized project administrator should verify identity independently,
  use supported Neon Console recovery tools or contact Neon support.
  Preserve both account IDs and artist grants. Never edit managed tables,
  disclose a code, or use a second artist's password to recover the first.

### Deployment and development checks

Use the existing branch-specific Auth URL, cookie secret and Data API
URL. Check the trusted origin, email/password sign-in and
[Email OTP](https://neon.com/docs/auth/guides/plugins/email-otp) support for
existing accounts with registration closed. The installed Next server SDK
uses `emailOtp.sendVerificationOtp` with the reset purpose and
`emailOtp.resetPassword`. Validate the managed branch accepts both calls
before release. Do not enable registration to resolve an OTP problem.

Use Neon's built-in sender. The generic request message intentionally
does not confirm delivery or account existence. Check the address,
spam folder, newest code, branch, provider throttling and delivery
diagnostics before retrying. Do not log credentials, request bodies,
inbox addresses or recovery codes. No additional email service is needed
for the initial checks.

1. Use only a disposable development account and inbox, on a confirmed
   development endpoint. Never reset an existing artist's password in tests.
2. In two separate browser profiles, check sign-in and reset delivery.
   Check wrong, expired and reused codes, matching passwords, sign-in with
   the new password, and session behavior against the branch setting.
   Verify a non-artist still cannot open the studio.
3. For a disposable account already authorized for development, try an
   incorrect current password, then change it with unsaved biography text.
   Confirm the edit remains, password fields clear and the other browser
   must authenticate again. Verify the separate maintenance account retains
   access. Do not grant access solely to run this test without approval.
4. With two studio tabs and an unsaved edit, check the warning at 28
   minutes, stay signed in and check both tabs. Let the next countdown
   finish. Verify the sign-in message and denied access after reload.
   Repeat with a sleeping tab and with offline sign-out followed by retry.
5. In both editors change, revert, save, and simulate a failed save. Check
   image cancellation, continue editing, discard and reload. Run the
   painting-form and dashboard smoke scripts with CHROME set to Chromium.

### Unsaved edits

The editors compare fields with saved values. Pending image selections
count as edits. Ordinary same-tab links show a dialog. Discard waits for
in-progress saves. Refresh, close and external navigation use the browser's
native beforeunload prompt when available. Browsers may suppress it without
prior interaction, during mobile suspension or when closing a process.
App Router history traversal, programmatic navigation and required auth
redirects are not reliably interceptable. No history patch, automatic
save, persistent drafts or browser image storage is used. Save before
leaving or signing out. The indicator cannot extend an expired session.

### Verify migrations through the Neon Data API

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

### Local Docker test

Build from the project root. Docker uses Node 22 and standalone output.
The default Next.js build used by Vercel stays unchanged.

```sh
docker build -t gallery:local .
docker run --rm --cpus 1 --memory 1g -p 127.0.0.1:3000:3000 \
  --env-file .env.local gallery:local
```

Use a development-only file containing just the seven settings above in
plain Docker KEY=value format, without shell quotes or interpolation.
If your Next.js file has additional keys or quoting, prepare a separate
ignored `.env.docker-dev` and substitute that path. Docker administrators
can inspect container environments. Stop the container after testing.

In another terminal run `curl -fsS http://localhost:3000/api/health`.
Expect HTTP 200 and `{"status":"ok"}`. This checks the server only.
Visit `/gallery` and `/admin/login` to exercise Neon separately.
On development, create a test draft, upload and replace a photo, edit
dimensions and publish. Verify WebP delivery, then hide it. In a signed-out
window verify that draft and hidden detail and image URLs return 404.
Check that a non-artist cannot save changes. Use only disposable test art.

See the [Fly.io deployment and rollback guide](docs/fly-deployment.md).

## Shared artist profile

Sign in at `/admin`, choose **Artist profile**, edit **Display name** and
**Biography**, then
select **Save changes**. The name appears across the gallery and in page
metadata. Whitespace is collapsed and the limit is 80 characters. Both
authorized artists manage the same profile independently of account names.
The public About page displays the biography as plain text up to 5,000
characters. Paragraph breaks are preserved. Clear the field and save to
omit the biography. Both fields share a single version and save together.

For both new and partially initialized databases, follow the
[database-first sequence](#database-first-release-and-rollback).
The first profile migration seeds the shared row. Anonymous and authenticated users can read
the single public row. Only authenticated users passing `public.is_artist()`
can update its display name and biography. The version trigger advances updated_at on each write. Application
roles cannot insert or delete rows. No account grants change.

If the profile table already exists, apply only migrations that are still pending.
Each save compares the original timestamp with the stored version. If the
profile changed, copy any text you want to keep and reload the saved profile
before editing again. If confirmation fails, check both saved fields first.

### Development checks

With the app running locally, try a blank name and a name over 80 characters.
Verify that each error retains the input. Save a distinct name with extra
spaces, refresh the editor and confirm the normalized value. Sign out and
run `node tests/profile-smoke.mjs "Saved Name"` with the actual normalized
name. Set `EXPECTED_BIOGRAPHY` to the saved plain text to verify the About
page, or set it to an empty string to check omission. Use synthetic examples
for edit tests. This checks public pages, a linked artwork when available, a repeat
request and signed-out admin redirects. Verify the second artist sees the
same name and a non-artist cannot edit it. Restore the original name and
repeat the public checks. Run the painting workflow above as well.

### Production prerequisite

Follow the [database-first sequence](#database-first-release-and-rollback).
Apply the versioned profile update as the table owner. It removes direct
updates and requires the version-checked function for saves. Pause legacy
writers before this step. Verify the function through the target Data API
before enabling a compatible editor. Keep editing paused on rollback if the
fallback cannot call that function.

The biography migration initializes the existing row with the prior generic
About text. Never reapply it. Confirm one row with
`SELECT count(*) FROM public.artist_profile;` and verify
public Data API access before releasing the app. The editor requires this
row at runtime. Keep the regression suite on development only.

## Managing artwork

In the editor, choose the upload destination before selecting or dropping a file.
With an existing image the default replaces the first photograph. Choose the
add option to keep it and append another. Save one file at a time, up to six
photos including the primary. Move a photo or choose **Make primary** and save.
Removing the last photo requires a replacement or leaving published visibility.
Thumbnails and the homepage use the primary. Visitors can choose other photos
on the detail page.

The public gallery starts newest first. Use **Gallery order** to drag works
or move them with buttons, then save. Publishing or republishing puts a work
first. Hiding, unpublishing or deleting removes it. Dashboard sorting is local
to the dashboard. Collections and featured works follow gallery order. The
homepage uses up to three published featured works, including sold works,
with the first as hero. With none selected it uses the first three published works.

Create or edit a collection or series in Collections. Give it a unique name
and optional description. Assign one collection per painting or leave it
unassigned. Only collections with published paintings appear publicly.
Deleting a collection unassigns its paintings and keeps their photos.

**Delete painting** permanently removes the saved work after confirmation.
If a save, delete or reorder reports a conflict, inspect the current version
in another tab before reloading. A reload discards unsaved changes.

### Application boundaries

Import the module that owns the behavior directly. A domain directory can
contain both client-safe code and server-only integrations.

| Directory | Responsibilities |
| --- | --- |
| `lib/auth/` | Neon Auth initialization on the server and password rules |
| `lib/paintings/` | Painting validation and display, dashboard filtering, photo planning, upload limits and image processing |
| `lib/gallery/` | Published artwork queries and homepage selection |
| `lib/profile/` | Profile reads and versioned saves, display name and biography validation, public presentation |
| `lib/observability/` | Typed server logs, optional Sentry error capture and telemetry sanitization |
| `lib/metadata/` | Page title formatting and profile-aware metadata |

Shared database and private object storage access stay in the server-only
`lib/db.ts` and `lib/storage.ts` modules. The UI class-name helper stays in
`lib/utils.ts`. Use type-only imports when the browser needs a server module's
types without its implementation.

- `lib/gallery/gallery.ts` filters for published works and requests public collection
  fields through the foreign key. The homepage ranks featured paintings first
  and retrieves three candidates. Detail and metadata reuse a single request-
  scoped lookup. The image route independently checks the current attachment.
- `app/admin/editor-painting.ts` defines the fields sent to the client on load
  and after a save. This projection minimizes data transfer. Artist checks and
  database policies still enforce access. The editing revision, saved values,
  photo IDs and deletion confirmation advance together on a confirmed save
  or a fresh editor load. An unrelated refresh must not replace this snapshot.
- `lib/paintings/painting-upload.ts` defines shared image limits. Browser preparation
  provides early feedback. The server independently validates and encodes in
  `lib/paintings/painting-image-processing.ts`. The painting action coordinates storage,
  revision-checked writes and reconciliation. Keep these operations ordered.

### Storage and concurrent edits

The sole primary reference is paintings.photo_path. Ordered secondary_paths
and the primary change in one revision-checked row update. The database
derives photo_ids in display order from a permanent registry of single-use
private keys scoped to the painting ID. Keep the registry and lifecycle
receipts even after deletion. The artwork route resolves a photo UUID against
the current RLS-visible row. Never pass bucket paths as request parameters.

Confirm a revision-matched database deletion or its matching lifecycle
receipt before removing objects. A cleanup warning means the painting was
deleted but some private files may remain. The deletion transaction records
all attached photo IDs and outstanding IDs on the exact lifecycle receipt.
After an interruption, open the artist dashboard and retry pending cleanup.
Each successful private object deletion removes one pending ID. Retries may
repeat the same storage delete safely. No background service runs. Receipts
from before migration 006 have no manifest and require manual investigation.
The cleanup migration must precede the updated dashboard. After an uncertain write, reconcile
the current attachments. Retain objects when in doubt. Before manual cleanup,
drain writers and verify that no primary or secondary reference exists and
no upload is in flight. Never reuse a retired key or painting ID.

### Database-first release and rollback

Repeat these steps separately for each approved environment. Complete
development checks before requesting production approval.

1. Confirm the target branch and database, a recoverable backup of database
   and media, and which migrations have been applied. Pause artist writes and
   drain old requests. Check existing keys match their painting ID and are
   unique. Inspect the schema before resuming a partial rollout.
2. Apply only pending files in neon/migrations in this order, stopping on
   any error. Each file commits separately.
   On a fresh database configure Neon Auth and the Data API roles first.
   On an existing database skip every applied file. Never replay seed data.

   1. `001_gallery.sql`
   2. `002_multiple_artist_accounts.sql`
   3. `202612170001_artist_profile.sql`
   4. `202612170002_profile_version.sql`
   5. `202612170003_artist_biography.sql`
   6. `202612180001_versioned_profile_update.sql`
   7. `202612200001_painting_lifecycle.sql`
   8. `202612200002_painting_photos.sql`
   9. `202612200003_featured_paintings.sql`
   10. `202612200004_collections.sql`
   11. `202612200005_gallery_order.sql`
   12. `202612200006_deletion_cleanup.sql`

3. Refresh that database's Data API schema cache as described above. On
   development use `neon data-api refresh-schema --branch development --database neondb`.
   Verify actual anonymous published queries including photo_ids, featured,
   collection_id and gallery_rank, collection reads and denial of receipts,
   key registry, reorder_gallery, pending_cleanup and finish_cleanup. With a development artist verify revision
   reads and a stale reorder returning false. Run neon/tests/rls.sql on
   development only with ON_ERROR_STOP and verify ROLLBACK. Sequence numbers
   can advance during tests without affecting relative order.
4. Only after schema and API verification release the matching application,
   retire old editor sessions, smoke-test and reopen writes. The old app
   can read primary images throughout. Triggers support legacy single-photo
   replacements but reject legacy primary changes after a work has ever
   had secondary photos. Old clients lack revision checks and ignore new
   presentation settings. Avoid mixed editor versions.
5. For rollback pause writes, retain the additive schema and media, and use
   the compatible build below for reads while repairing forward. Do not drop columns
   or restore an older database over newer storage. A database restore alone
   cannot recover removed files.

### Prepare the rollback build before release

From a clean reviewed checkout with the pre-feature commit available locally,
prepare and validate the fallback before serving multi-photo pages.

```sh
fallback=$(bash scripts/prepare-gallery-rollback.sh) && (
  cd "$fallback" && npm ci && npm test && npm run build
)
```

The script exports the pinned previous application into a new temporary
directory and copies the current artwork route, `lib/paintings/photos.ts`
and the image identity regression test. Keep the resolver self-contained or
include any new runtime dependencies in the rollback script. Record the
tested artifact for each host. Keep the migrated database.
Do not restore an unpatched legacy deployment, including via DNS or traffic
switching. It ignores photo selectors and returns the wrong canvas. With the
compatible build verify a previously open page's secondary URL returns that
photo even after promotion, removed and inaccessible photos return 404, and
the URL without a selector still serves the current primary. Keep artist
writes paused until the current editor and pending cleanup controls return.

### Development smoke checks

- Use disposable artwork and both artist and non-artist sessions. Verify
  protected routes and mutation denials. Test portrait and landscape photos
  on mobile and desktop, all six slots, failed saves, replacement, promotion,
  removal and keyboard detail navigation. Check anonymous primary and secondary
  requests for hidden, draft, removed and deleted photos return 404.
- Feature a sold work, change publication and order, and check hero, fallback,
  collection filters and the complete gallery. Rename and remove a collection
  and verify paintings remain. Exercise drag and keyboard ordering.
- Open stale editors and competing order pages. Verify stale saves, deletions
  and reorders fail safely. Cancel deletion, then confirm on a disposable work.
  Check dashboard counts, detail access and private cleanup. Verify profile
  editing and sign-out still work.
