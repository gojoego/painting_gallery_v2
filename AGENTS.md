# AGENTS.md

## Project purpose

This repository contains a secure original-painting gallery and protected
artist-management application built with Next.js, TypeScript, and Supabase.

Preserve the separation between the public gallery and the protected artist
interface. Authentication, row-level security, private media, and artwork
visibility are core product requirements.

## Before changing code

1. Read `README.md` and `VALIDATION.md`.
2. Inspect the relevant database migration and RLS policies.
3. Review existing tests before changing behavior.
4. Check the working tree and preserve unrelated changes.
5. Follow the current Next.js documentation identified in the generated rules
   below instead of relying on remembered framework behavior.

Do not treat route redirects, middleware, proxy logic, or hidden UI elements as
authorization boundaries. Authorization must remain enforced in server code,
PostgreSQL RLS, and Storage policies.

## Current scope

The current milestone includes:

- Public gallery and artwork-detail pages
- Artist authentication and administration
- Private image storage and processing
- Draft, published, and hidden visibility
- Available and sold status

Do not add payments, public registration, customer accounts, or inquiry
collection unless explicitly requested.

## Security requirements

- Never expose or add a Supabase service-role key.
- Never weaken RLS or Storage policies to make a feature work.
- Never make the `paintings` bucket public.
- Never commit credentials, tokens, passwords, or real customer data.
- Every administrative page and mutation must enforce artist authorization.
- Successful authentication alone does not grant artist access.
- Preserve private access for draft, hidden, unattached, and replaced images.
- Maintain server-side validation even when client-side validation exists.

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

Accept only JPEG, PNG, and WebP input.

Images must remain:

- Limited to 40 megapixels when decoded
- Correctly oriented
- Resized within 2400 × 2400 without cropping
- Stripped of metadata
- Encoded as WebP
- Stored under unique paths in the private bucket

Do not delete the previous image until the database references its replacement.
Attempt to remove a new upload if its corresponding database operation fails.

## Database changes

Create a new timestamped migration for schema or policy changes. Do not modify
an already-applied migration unless explicitly instructed.

Keep migrations transactional where possible and avoid changing unrelated
resources. Update the SQL policy tests whenever authorization behavior changes.

## Engineering practices

- Preserve strict TypeScript typing.
- Follow existing project patterns before introducing new abstractions.
- Keep client components as small as practical.
- Perform privileged operations in server-side code.
- Preserve accessibility and responsive behavior.
- Do not add speculative dependencies or configuration.
- Do not substitute demonstration content when configuration is missing.
- Make focused changes and avoid unrelated refactoring.

## Verification

After changes, run:

```bash
npm run lint
npm run typecheck
npm test
npm run build

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
