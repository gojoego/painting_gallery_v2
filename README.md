# Jane Doe — Original Painting Gallery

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
