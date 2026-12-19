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
The suite rolls back its fixtures. Hosting changes require no migrations.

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

After migrations 001 and 002, open `neon psql development` from the project
root. For a database that has not yet received the profile migration, run
the following once in psql.

```sql
\set ON_ERROR_STOP on
\i neon/migrations/202612170001_artist_profile.sql
\i neon/migrations/202612170002_profile_version.sql
\i neon/migrations/202612170003_artist_biography.sql
\i neon/migrations/202612180001_versioned_profile_update.sql
\i neon/tests/rls.sql
```

The migration seeds Jane Doe. Anonymous and authenticated users can read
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

Before deploying this version, verify the production project, branch and
database in Neon. Check that migrations 001 and 002 are already present
and check which profile migrations have run. In the production SQL editor,
apply each pending profile migration once in the order above, including
`202612170002_profile_version.sql` and `202612170003_artist_biography.sql`.
Apply `202612180001_versioned_profile_update.sql` last as the table owner.
It removes direct updates and requires `public.update_artist_profile` for saves.
The currently deployed editor writes directly and cannot save after this step.
The new editor cannot save before the function exists. Pause editing, apply
the migration, refresh the schema cache and verify the function via the Data API, then release the
new editor and reopen the form before saving. Public reads remain available.
Rolling back to the old editor leaves saves disabled. Keep editing paused
until a function-compatible release is restored.

The biography migration initializes the existing row with the prior generic
About text. Never reapply it. Confirm one row with
`SELECT count(*) FROM public.artist_profile;` and verify
public Data API access before releasing the app. The editor requires this
row at runtime. Keep the regression suite on development only.
