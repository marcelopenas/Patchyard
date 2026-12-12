---
icon: lucide/variable
---

# Environment variables

This repo uses two runtime env mechanisms, and `.env.example` is the single inventory for both — it is the only tracked file that names every variable, grouped by consumer. Never commit real values: `.env`, `.env.*` and `.dev.vars*` are all git-ignored.

## Client (Vite)

Copy the CLIENT section of `.env.example` into `src/client/.env`. Vite only exposes variables prefixed `VITE_`; a bare root `.env` is **not** loaded.

| Variable | Status | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | optional | Override the API origin used by the SPA. Defaults to `''` (same origin); only needed when running the client against a separately hosted Worker. |
| `VITE_VAPID_PUBLIC_KEY` | optional | Public VAPID key for Web Push (safe to expose). The Settings page reports "not configured" when unset. Must match the Worker's key pair. |

## Worker (wrangler)

Copy the WORKER section into `src/worker/.dev.vars` for local development; in production set the same names with `wrangler secret put` (secrets) or `[vars]` in `wrangler.toml` (non-secret config).

| Variable | Status | Purpose |
| --- | --- | --- |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | used today | GitHub OAuth App credentials. Scopes requested: `read:user`, `user:email`. |
| `SESSION_SECRET` | used today | Better Auth secret for sessions, cookies and OAuth state. Generate with `openssl rand -base64 32`. |
| `GITHUB_API_TOKEN` | used today | GraphQL token for scheduled ingestion and maintainer lookups. Required: GraphQL has no anonymous access. Read-only; never used for authenticated user actions. |
| `ENCRYPTION_KEY` | reserved | Not read by the code today — listed so the production secret set is known (M6 push payload encryption). |
| `VAPID_PRIVATE_KEY` | reserved | Web Push delivery (M4+). |
| `EMAIL_PROVIDER_KEY` | reserved | Email delivery (M5+). |

## Deploy-time (CI / shell only)

Required by `deploy.yml` / `preview.yml` for `wrangler d1 migrations apply` and `wrangler deploy`. Stored as GitHub Actions secrets in the `production` / `preview` environments, never in a local file:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

`APP_URL` is configuration, not a secret — it defaults to `http://localhost:5173` in `wrangler.toml` and is set to your Worker URL at deploy time via the `APP_URL` GitHub variable. Use the full origin only (`https://patchyard.marcelopenas.workers.dev` upstream; replace with your Worker URL, no path or trailing slash); see [Configuration](configuration.md#app_url-format).
