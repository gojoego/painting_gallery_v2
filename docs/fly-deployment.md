# Fly.io deployment and recovery

Vercel stays live. Obtain separate approval for provisioning, production
configuration, deployment and DNS cutover. Hosting changes alone require no database
changes. Follow the [database-first release sequence](../README.md#database-first-release-and-rollback)
before a release with schema dependencies. Preserve both authorized accounts,
private storage and RLS.

## Capacity

Fly runs in Ashburn (`iad`) with Neon in Ohio (`us-east-2`). Expect some
cross-region latency. One shared CPU and 1 GB RAM run continuously.
The minimum keeps one primary-region Machine warm. Autostop can stop
extras. Use `--ha=false` on first deploy to avoid a second Machine.
No volume is needed. The filesystem is disposable.

Budget roughly $6.70/month for the running Machine at the
[Virginia rate](https://fly.io/docs/about/pricing/), plus traffic and any
builder or other charges. A single Machine avoids idle cold starts but
offers no redundancy during failure or replacement. Watch memory during
large Sharp conversions. Investigate OOM events before resizing.

## First setup after approval

From a clean approved revision, run `fly config validate --strict` and
`fly orgs list`. Confirm the existing organization's purchased credit
balance (approximately $500) in Billing. Stop if uncertain. Set
`FLY_ORG` to that organization's slug. Create the app once.

```sh
fly apps create painting-gallery-v2 --org "$FLY_ORG"
```

In the production Neon Auth trusted origins, add exactly
`https://painting-gallery-v2.fly.dev`. Retain all existing Vercel
origins. Keep localhost on development only. After sign-in, verify
session cookies and Server Action submissions over HTTPS. Users sign
in separately on each hostname.

Supply the [seven runtime settings](../README.md#development) from
production only to this production app. Use a strong independent cookie
secret. Prepare a private mode-600 file outside the repository with just
those KEY=value lines, or pipe equivalent output from a secret manager.
Disable shell tracing. Never echo values, upload the file as an artifact
or pass secrets to Docker builds. Set FLY_ENV_FILE to the private path.

```sh
fly secrets import --stage -a painting-gallery-v2 < "$FLY_ENV_FILE"
fly secrets list -a painting-gallery-v2
```

Verify names and staged status. Securely remove temporary copies.
Staged settings take effect on deployment. Never mix branches.

## Release

Before each release record the current Git revision, configuration and
last good image from `fly releases --image` if available. Confirm the
artist has finished any active Fly upload. Run the README checks and
development smoke tests. Choose one approved deployment method.

- Locally, set both public variables below for browser monitoring or leave
  both unset to disable it. From the reviewed commit run

  ```sh
  fly deploy --remote-only --ha=false \
    --build-arg "NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN:-}" \
    --build-arg "NEXT_PUBLIC_SENTRY_ENVIRONMENT=${NEXT_PUBLIC_SENTRY_ENVIRONMENT:-}"
  ```

- For GitHub Actions configure the `fly-production` environment first.
  Under **Settings → Environments → fly-production → Environment variables**,
  optionally set `NEXT_PUBLIC_SENTRY_DSN` to the public ingestion DSN and
  `NEXT_PUBLIC_SENTRY_ENVIRONMENT` to `production`. Leave both unset to
  disable browser monitoring. Avoid repository or organization defaults
  for these names because GitHub can inherit them.
  Restrict deployment to main, require approval and disable self-review
  where supported. Leave the token unset until authorized. With the GitHub
  CLI authenticated to this repository, use a short-lived app token.

```sh
set -o pipefail
fly tokens create deploy -a painting-gallery-v2 --expiry 720h |
  gh secret set FLY_API_TOKEN --env fly-production
```

Rotate before expiry and revoke replaced tokens. Dispatch **Deploy to Fly**
on main only. The workflow runs CI on the same commit and skips deployment
if validation fails. Pushes and pull requests cannot trigger a Fly deploy.

## Production smoke checks

```sh
fly status
fly checks list
fly logs
```

Stop streaming with Ctrl-C. Keep logs private. Check for one running
Machine in iad, healthy checks and no repeated restarts. Run

```sh
curl -fsS https://painting-gallery-v2.fly.dev/api/health
```

- Confirm HTTP redirects to HTTPS and health returns 200. Health does
  not exercise Neon. Check gallery, details and WebP images separately.
- Compare current published artwork with Vercel. Confirm both authorized
  users can sign in and open the editor without saving. Sign out.
- Check anonymous admin redirection and 404 responses for known draft
  and hidden detail and image URLs. Keep private identifiers out of logs
  shared with others. Perform mutation and replacement tests on development.
- Verify Vercel remains available. Both hosts share production data.
  Avoid concurrent edits of the same painting.

## Rollback

After multi-photo pages have been served, only use a release with the
selector-aware artwork route on **every** traffic target. Prepare and verify
the [compatible fallback](../README.md#prepare-the-rollback-build-before-release)
before rollout. Pause artist writes. A previously healthy legacy image or
DNS target that ignores photo selectors is ineligible for rollback.

Before DNS cutover keep users on Vercel. For a bad Fly release, use
`fly releases --image` to find the last healthy image. From the matching
reviewed configuration, with approval, run

```sh
fly deploy --image "$LAST_GOOD_IMAGE" --ha=false
```

An image rollback reuses the browser settings compiled into that image.
Verify they suit the target environment. Do not pass build arguments to
`--image`. Repeat the smoke checks. Image rollback does not restore secrets or data.
Correct changed secrets separately with approval. Never restore a database
snapshot for a hosting rollback. Preserve new artist uploads. If there is
no healthy release, leave Vercel serving traffic.

## Future domain and TLS

After separate approval, save existing DNS values and TTLs, keep Vercel
configured, and add `https://gallery.example.com` to production Neon Auth.
Include `https://www.gallery.example.com` only if serving www too.

```sh
fly certs add gallery.example.com
fly certs setup gallery.example.com
fly ips list
fly certs check gallery.example.com
```

Follow Fly's displayed validation instructions. Prefer DNS prevalidation
before switching traffic. Repeat for www if needed. At approved cutover
use the exact apex A/AAAA records and www target supplied by Fly.
Preserve unrelated records. Check certificate issuance, HTTPS, sign-in
and the full read-only checklist on each hostname. If checks fail,
restore the recorded Vercel DNS values under the approved rollback plan
and monitor both hosts through TTL expiry.

## Monitoring

Follow the [monitoring guide](observability.md) for optional settings and incident
response. After approval, configure `SENTRY_DSN`, `SENTRY_ENVIRONMENT` and `LOG_LEVEL`
at runtime through the existing Fly secret procedure. Changing or disabling
browser monitoring requires rebuilding the application image. Only the two
public browser settings belong in build arguments. Keep `SENTRY_AUTH_TOKEN`
out of Fly builds and Machines. Never pass Neon or storage credentials to builds.
Use `fly logs` and `fly checks list` to compare operation failures with Machine health and releases.
