---
icon: lucide/rocket
---

# Deploy your own

A complete walkthrough for running Patchyard on your own Cloudflare account. It covers the
Cloudflare resources, every secret and how to generate it, the GitHub OAuth app, local verification
and the first production deploy. Allow about 20 minutes.

## 1. Prerequisites

| Tool | Version | Why |
| --- | --- | --- |
| [Bun](https://bun.sh/) | ≥ 1.4.5 | Package manager, script runner and the `bunx` command below |
| Git | any recent | Clone/fork |
| Cloudflare account | active account | Worker, D1, KV |
| GitHub account | active account | Repository + OAuth app |

```bash
git clone https://github.com/marcelopenas/Patchyard.git patchyard
cd patchyard
bun install
bunx wrangler login
bunx wrangler whoami        # prints the account ID shown in the dashboard
```

## 2. Create the Cloudflare resources

```bash
bunx wrangler d1 create patchyard
bunx wrangler kv namespace create KV
```

Copy the printed `database_id` and KV `id` into `src/worker/wrangler.toml`:

```toml
account_id = "<your account id>"

[[d1_databases]]
binding = "DB"
database_name = "patchyard"
database_id = "<d1 database id>"
migrations_dir = "../../migrations"

[[kv_namespaces]]
binding = "KV"
id = "<kv namespace id>"
```

Choose your Worker name and public URL. The upstream repository uses
`name = "patchyard"` and `https://patchyard.marcelopenas.workers.dev`; replace `patchyard.marcelopenas` with your own
Worker name and account subdomain (or a custom domain). The Worker name and the Cloudflare
workers.dev subdomain are what form the hostname.

`APP_URL` is the full origin only — scheme + host, no path, no trailing slash:

- Local: `http://localhost:5173`
- workers.dev: `https://patchyard.marcelopenas.workers.dev` for the upstream deployment (keep `.workers.dev`)
- Custom domain: `https://patchyard.example.com`

The OAuth callback becomes `<APP_URL>/api/auth/callback/github`, so it must match the URL users
actually open.

```toml
[vars]
APP_URL = "http://localhost:5173"   # local default; production is passed at deploy time
```

`DECLARED_REPOS` is optional; see [Configuration](configuration.md).

## 3. Generate the random secrets

| Secret | How to generate it |
| --- | --- |
| `SESSION_SECRET` | `openssl rand -base64 32` (or `bun -e "console.log(crypto.randomBytes(32).toString('base64'))"`) |

`SESSION_SECRET` signs sessions, cookies and OAuth state. It must be at least 32 characters. Rotating
it invalidates every active session, which is expected.

`ENCRYPTION_KEY`, `VAPID_PRIVATE_KEY` and `EMAIL_PROVIDER_KEY` are reserved for later milestones and
can be omitted today. If you enable Web Push before then, generate a VAPID pair with
`bunx web-push generate-vapid-keys`; put the private key on the Worker and the public key in
`src/client/.env` as `VITE_VAPID_PUBLIC_KEY`.

## 4. Create the GitHub OAuth app

1. Open **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Fill in:
   - **Application name**: Patchyard (or your deployment name)
   - **Homepage URL**: your `APP_URL`
   - **Authorization callback URL**: `<APP_URL>/api/auth/callback/github`
3. Create the app, copy the **Client ID**, then **Generate a new client secret** and copy that too.

These become `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Email/password sign-in works without
them; GitHub sign-in does not.

## 5. Create the GitHub API token

All GitHub data reads use the **GraphQL** API, which requires a token. Use a **fine-grained personal
access token** — it is the least-privilege option and has read-only access to public repositories.

Create it at **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained
tokens → Generate new token**:

| Setting | Value |
| --- | --- |
| Token name | `patchyard-ingestion` |
| Expiration | 90 days (set a rotation reminder) |
| Resource owner | your account |
| Repository access | **Public repositories (read-only)** |
| Account permissions | none |
| Organization permissions | none |

Repository permissions (read-only only):

| Permission | Why |
| --- | --- |
| **Metadata** | Mandatory baseline for fine-grained tokens |
| **Contents** | Reads `.github/security-help.yml` and workflow files |
| **Issues** | Issue search |
| **Pull requests** | Repository health (merge rate, review response) |

No write permissions are needed. The Worker sends it as `Authorization: Bearer …`.

A classic token still works as a fallback (`public_repo` scope, or no scopes for public read-only
data), but it is broader than necessary. Avoid classic tokens with `repo`, `write:*`, or organization
scopes.

Copy the token into `GITHUB_API_TOKEN`. GraphQL has a 5 000 point/hour budget; the Worker tracks it
in KV and refuses to spend the last few points. Without a token the ingestion jobs are skipped and
the feed stays empty.

## 6. Configure local development

Create `src/worker/.dev.vars` (git-ignored):

```bash
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
SESSION_SECRET=...
GITHUB_API_TOKEN=ghp_...
```

Optionally create `src/client/.env` from the CLIENT section of `.env.example` (only
`VITE_API_URL` and `VITE_VAPID_PUBLIC_KEY` exist).

```bash
bun run db:migrate:local
bun run dev
```

Open <http://localhost:5173>, sign in, and confirm `/api/config` reports `githubAuth: true`. Run
`bun run ingest:local` to seed the feed from GitHub.

## 7. First production deploy

### Option A — GitHub Actions (recommended)

1. Push the repository to GitHub (a fork is fine).
2. **Settings → Secrets and variables → Actions → Variables → New repository variable**:
   - `APP_URL` = `https://patchyard.marcelopenas.workers.dev` (replace with your own Worker URL)
   `deploy.yml` reads it as `${{ vars.APP_URL }}`; if unset it falls back to the upstream deployment.
3. **Settings → Environments → New environment** → `production` (add required reviewers if you
   like). Under **Environment secrets**, add exactly these two names:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`

   The workflow reads them as `${{ secrets.CLOUDFLARE_API_TOKEN }}` and
   `${{ secrets.CLOUDFLARE_ACCOUNT_ID }}`. Environment secrets are intentional: they keep the
   deploy credentials scoped to the job that uses them. Repository-level secrets with the same
   names also work as a fallback.
4. Create a Cloudflare API token at **My Profile → API Tokens → Create Token → Custom token**:
   - Account → **Workers** → **Editor** (the current granular permission; this replaces the legacy
     “Workers Scripts → Edit”)
   - Account → **D1** → Edit
   - Account → **Workers KV Storage** → Edit
   - Account → **Account Settings** → Read
   - Optional: Account → **Workers Tail** → Read (live logs)
   - Zone → **Workers Routes** → Edit only if you attach a custom domain

   If your dashboard still shows only the old permission names, **Workers Scripts → Edit** remains
   accepted as the legacy equivalent.
5. Optionally create a `preview` environment with the same two secrets for same-repo PR previews.
6. Push to `main`. `deploy.yml` installs, builds, applies `migrations/*.sql` to the remote D1, and
   deploys `dist/worker` to the Worker.

The Worker secrets are **not** read from GitHub Actions — set them on the Worker once (next step).

### Option B — manual bootstrap

```bash
bun run build
bun run db:migrate            # remote D1, uses your wrangler login or CLOUDFLARE_* env vars
bunx wrangler deploy --config dist/worker/wrangler.json --var APP_URL:https://patchyard.marcelopenas.workers.dev
```

Then attach the runtime secrets:

```bash
cd src/worker
bunx wrangler secret put SESSION_SECRET
bunx wrangler secret put GITHUB_API_TOKEN
bunx wrangler secret put GITHUB_CLIENT_ID
bunx wrangler secret put GITHUB_CLIENT_SECRET
```

or add them in **Cloudflare Dashboard → Workers → `patchyard` → Settings → Variables and Secrets**.
Secrets apply immediately; no redeploy is required.

## 8. Verify the deployment

```bash
curl https://patchyard.marcelopenas.workers.dev/health
curl https://patchyard.marcelopenas.workers.dev/api/config
```

- `/health` → `{"status":"ok",...}`
- `/api/config` → `{"githubAuth":true,"emailPassword":true}`
- Open the site, sign in with GitHub or email/password, and load `/feed`.
- The feed fills from the hourly cron rotation (one job per hour, five jobs total), so a brand-new
  deployment can take about five hours to look full. The same cron refreshes the anonymous cache
  every hour. Local `bun run ingest:local` is the fast path for testing; in production
  `DECLARED_REPOS` and `GITHUB_API_TOKEN` do the same work on each pass.

## 9. Optional: publish the docs site

Enable **Settings → Pages → Build and deployment → GitHub Actions**, then push a change under
`docs/**` or run the `Docs` workflow manually. `docs.yml` builds with Zensical and publishes `site/`.

## 10. Rotate or change secrets

| What | How |
| --- | --- |
| `SESSION_SECRET` | `wrangler secret put SESSION_SECRET`; all sessions are signed out |
| `GITHUB_API_TOKEN` | Create a new token in GitHub, then `wrangler secret put GITHUB_API_TOKEN` |
| `GITHUB_CLIENT_SECRET` | Regenerate in the OAuth app, then `wrangler secret put GITHUB_CLIENT_SECRET` |
| `CLOUDFLARE_API_TOKEN` | Create a new token, update the GitHub Environment secret |
| `APP_URL` | Update the GitHub variable and the OAuth callback, then redeploy |

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Worker fails to start: `node:crypto` | `nodejs_compat` missing | Keep `compatibility_flags = ["nodejs_compat"]` in `wrangler.toml` |
| GitHub button opens and GitHub says `redirect_uri` mismatch | OAuth callback does not match `APP_URL` | Set it to `<APP_URL>/api/auth/callback/github` |
| `/api/config` shows `githubAuth:false` | OAuth credentials missing on the Worker | `wrangler secret put GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` |
| Sign-in returns 500 or “Invalid origin” | `SESSION_SECRET` missing or `APP_URL` wrong | Set the secret and redeploy with the correct `APP_URL` |
| Feed stays empty, `repos: 0` | No token or no cron run yet | Set `GITHUB_API_TOKEN`; wait for the cron or check Worker logs |
| Deploy says `workers.dev` subdomain missing | Account has no workers.dev subdomain | Enable it in the Cloudflare dashboard (Workers & Pages) |

See [Configuration](configuration.md) for the full variable inventory and [Workflows](workflow.md) for
the CI/CD matrix.
