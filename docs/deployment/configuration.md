---
icon: lucide/sliders-horizontal
---

# Configuration

Patchyard is configured entirely through files, environment variables and secrets — there is no
maintainer console or admin UI. This page is the complete inventory: what each knob is, where it
lives, and whether it is secret.

## Where configuration lives

| Surface | Location | Committed? |
| --- | --- | --- |
| Worker infrastructure, bindings, vars, cron | `src/worker/wrangler.toml` | Yes |
| Worker secrets (local) | `src/worker/.dev.vars` | No (git-ignored) |
| Worker secrets (production) | Cloudflare Worker secret | No |
| Client runtime config | `src/client/.env` (`VITE_*`) | No (git-ignored) |
| Deploy credentials | GitHub Environments `production` / `preview` | No |
| Maintainer declarations | `.github/security-help.yml` in each repository; optional `DECLARED_REPOS` allowlist in `wrangler.toml` | Yes |
| Docs site | `zensical.toml` | Yes |
| Tooling | `bun.lock`, `.oxlintrc.json`, `.oxfmtrc.json`, `lefthook.yml`, `src/client/components.json`, `src/client/vite.config.ts` | Yes |

Only `.env.example` is tracked on the environment side; it documents every variable without values.

## Worker (`wrangler.toml`)

```toml
name = "patchyard"
compatibility_date = "2024-11-01"
compatibility_flags = ["nodejs_compat"]   # Better Auth uses node:crypto
account_id = "YOUR_CLOUDFLARE_ACCOUNT_ID"

[[d1_databases]]
binding = "DB"
database_name = "patchyard"
database_id = "YOUR_D1_DATABASE_ID"
migrations_dir = "../../migrations"

[[kv_namespaces]]
binding = "KV"
id = "YOUR_KV_NAMESPACE_ID"

[assets]
directory = "../../dist/client"
binding = "ASSETS"
not_found_handling = "single-page-application"

[vars]
APP_URL = "http://localhost:5173"
# Optional: repos whose .github/security-help.yml is read even if they are not
# otherwise indexed. Comma-separated owner/name.
DECLARED_REPOS = ""

[triggers]
crons = ["0 * * * *"]
```

| Setting | Purpose |
| --- | --- |
| `compatibility_flags = ["nodejs_compat"]` | Required by Better Auth (`node:crypto`, `node:async_hooks`) |
| `DB` / `migrations_dir` | D1 database and the SQL migrations applied by CI and `db:migrate*` |
| `KV` | API rate-limit counters, public response cache and GitHub GraphQL budget snapshots |
| `ASSETS` | Serves `dist/client`; unknown paths rewrite to `index.html` |
| `APP_URL` | Canonical origin. Better Auth builds redirects and the SPA/OAuth callback URLs from it |
| `DECLARED_REPOS` | Optional comma-separated `owner/name` list. The `declared` job fetches and applies each repo's `.github/security-help.yml` even before the repo is otherwise indexed |
| `[triggers] crons` | Hourly cache refresh + one ingestion job (`issues`, `advisories`, `health`, `declared`, `matching`), rotating every ~5 hours |

### `APP_URL` format

`APP_URL` is the **full public origin** of the site: scheme + host, no path, no trailing slash.

| Environment | Example |
| --- | --- |
| Local dev | `http://localhost:5173` |
| Workers.dev (upstream) | `https://patchyard.marcelopenas.workers.dev` |
| Custom domain | `https://patchyard.example.com` |

For your own workers.dev deployment, replace `patchyard.marcelopenas` with your Worker name and account subdomain. For a custom domain, use that hostname instead.

Rules:

- Always include the scheme: `https://` in production, `http://` only for local development.
- Include the whole hostname, including `.workers.dev` and your account subdomain.
- Do not include a path (`/`, `/api`), a trailing slash, a port (unless local dev needs one), or query parameters.
- It must exactly match the origin users open in the browser, because Better Auth builds the OAuth callback from it:
  `<APP_URL>/api/auth/callback/github`.
- The Worker name in `wrangler.toml` determines the `workers.dev` hostname: `name = "patchyard"` with account subdomain `acme` → `https://patchyard.acme.workers.dev`.
- Keep the Worker name, the GitHub `APP_URL` variable and the OAuth callback identical.

The Cloudflare Vite plugin reads this file and writes the deployable config to
`dist/worker/wrangler.json`. Deploys use the top-level environment; the production `APP_URL` is
supplied at deploy time with `--var APP_URL:https://patchyard.marcelopenas.workers.dev` (the GitHub
`APP_URL` variable). There is no `[env.production]` deploy path — do not build with
`CLOUDFLARE_ENV=production`, which flattens the worker name and drops the top-level bindings.

## Worker secrets

| Secret | Required | Purpose |
| --- | --- | --- |
| `GITHUB_CLIENT_ID` | For GitHub sign-in | GitHub OAuth App client ID |
| `GITHUB_CLIENT_SECRET` | For GitHub sign-in | GitHub OAuth App client secret |
| `SESSION_SECRET` | Yes | Better Auth secret: signs sessions, cookies and OAuth state. `openssl rand -base64 32` |
| `GITHUB_API_TOKEN` | Yes | GraphQL token for ingestion. Prefer a **fine-grained** token with public repositories read-only + Contents/Issues/Pull requests read; no write scopes. Classic `public_repo` works but is broader |
| `ENCRYPTION_KEY` | Reserved | Future push payload encryption |
| `VAPID_PRIVATE_KEY` | Reserved | Web Push delivery; pair with `VITE_VAPID_PUBLIC_KEY` |
| `EMAIL_PROVIDER_KEY` | Reserved | Future email delivery |

Local setup — create `src/worker/.dev.vars` (git-ignored):

```bash
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
SESSION_SECRET=...
GITHUB_API_TOKEN=ghp_...
```

Production — set each value once on the Worker:

```bash
wrangler secret put SESSION_SECRET
wrangler secret put GITHUB_API_TOKEN
wrangler secret put GITHUB_CLIENT_ID
wrangler secret put GITHUB_CLIENT_SECRET
```

or use **Cloudflare Dashboard → Workers → `patchyard` → Settings → Variables and Secrets**.
CI does not need these; they live on the Worker. The GitHub OAuth callback must be registered as
`<APP_URL>/api/auth/callback/github`.

See [Secrets](secrets.md) for rotation and guardrails.

## Client (`src/client/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | No | Override the API origin. Defaults to same-origin; only needed when the SPA and Worker are hosted separately |
| `VITE_VAPID_PUBLIC_KEY` | No | Public Web Push key; Settings shows “not configured” when unset |

Create `src/client/.env` (git-ignored) and copy the CLIENT section of `.env.example`. Vite only
exposes `VITE_*`; a root `.env` is not loaded.

## GitHub Actions

`deploy.yml` and `preview.yml` read these from the GitHub Environments:

| Variable | Kind | Where | Purpose |
| --- | --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Environment secret | GitHub → Settings → Environments → `production`/`preview` | Deploy Workers, upload versions, apply remote D1 migrations |
| `CLOUDFLARE_ACCOUNT_ID` | Environment secret | same | Target account |
| `APP_URL` | Repository or environment variable | GitHub → Settings → Secrets and variables → Actions → Variables | Public Worker URL used at deploy time |

`APP_URL` is not a secret: set it as a GitHub repository/environment variable; `deploy.yml` passes it as `--var APP_URL:${{ env.APP_URL }}`.
`ci.yml`, `security.yml` and `docs.yml` need no application secrets.

## Maintainer declarations (`.github/security-help.yml`)

Declared work is committed to each project’s default branch. The `declared` ingestion job reads the
file with GraphQL (`object(expression: "HEAD:.github/security-help.yml")`), validates it, and applies
it to that repo’s feed entries. There is no UI: edit the YAML and commit it.

To onboard a repository that the issue/advisory jobs have not discovered yet, add it to
`DECLARED_REPOS` in `wrangler.toml`:

```toml
[vars]
DECLARED_REPOS = "acme/auth,acme/api"
```

The job fetches those repositories, stores their metadata and then reads their declaration. After
the first successful pass the repo is marked verified, so the allowlist entry is no longer strictly
required.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `version` | `1` | Yes | Schema version |
| `maintainers` | string[] | Yes | GitHub logins; at least one |
| `needs` | string[] | Yes | Kebab-case labels, e.g. `audit-auth-flow` |
| `engagement` | `public-pr` \| `private-advisory` | Yes | How contributions are accepted |
| `security_policy` | string | No | Defaults to `SECURITY.md` |
| `external_prs` | boolean | Yes | Whether external pull requests are welcome |
| `min_contributor_tier` | `0` \| `1` \| `2` | Yes | Suggested contribution level for the declared work (advisory; claims are not gated by it) |
| `issues` | number[] | No | Specific issue numbers to highlight |
| `setup_under_5_min` | boolean | Yes | Whether setup takes under five minutes |

```yaml
version: 1
maintainers: [octocat, hubot]
needs:
  - audit-auth-flow
  - fix-dependabot-backlog
engagement: public-pr
security_policy: SECURITY.md
external_prs: true
min_contributor_tier: 1
issues: [42, 108]
setup_under_5_min: true
```

A repo only receives `declared` items when this file validates. Repositories without it are still
indexed from detected issues and advisories.

## Runtime constants (tunable in code)

| Setting | Location |
| --- | --- |
| API rate limits (120/min anonymous, 600/min signed in) | `src/worker/src/lib/rate-limit.ts` call site in `src/worker/src/api.ts` |
| KV cache TTLs (feed/advisories/health 2 h, repo 1 h) | `src/worker/src/lib/cache.ts` |
| GitHub budget buffer (5 points) | `src/worker/src/lib/github.ts` |
| Session lifetime (30 days) | `src/worker/src/lib/better-auth.ts` |
| Cron schedule (hourly) | `src/worker/wrangler.toml` |

Changing these is a code change, reviewed like any other.
