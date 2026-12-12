---
icon: lucide/key-round
---

# Secrets

Patchyard has two secret surfaces: GitHub Actions secrets (used by the deploy workflows) and Worker runtime secrets (used by the API itself). Both are configured outside the repository; `.env`, `.env.*` and `.dev.vars*` are git-ignored and only `.env.example` documents their names.

## GitHub Actions secrets

Put these in **GitHub → Settings → Environments → `production` → Environment secrets** (and the
optional `preview` environment). The names are exact and are what the workflows read:

| Secret | Workflow reference | Scope |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | `${{ secrets.CLOUDFLARE_API_TOKEN }}` | Environment secret (`production` / `preview`) |
| `CLOUDFLARE_ACCOUNT_ID` | `${{ secrets.CLOUDFLARE_ACCOUNT_ID }}` | Environment secret (`production` / `preview`) |

Repository-level secrets with the same names also work, but environment secrets keep the credentials
scoped to the deploy job. Required token permissions:

- Account → **Workers** → **Editor** (replaces the legacy “Workers Scripts → Edit”)
- Account → **D1** → Edit
- Account → **Workers KV Storage** → Edit
- Account → **Account Settings** → Read
- Optional: Account → **Workers Tail** → Read
- Optional: Zone → **Workers Routes** → Edit (custom domain only)

`ci.yml`, `security.yml` and `docs.yml` need no secrets: the docs workflow uses the built-in
`GITHUB_TOKEN` (repo must be public with Pages enabled).

For local or manual deploys, export the same variables in your shell (never commit them) or use
`wrangler login`; Wrangler reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` automatically:

```bash
export CLOUDFLARE_API_TOKEN=...
export CLOUDFLARE_ACCOUNT_ID=...
bun run db:migrate
```

These are **deploy credentials**, not Worker runtime secrets. Do not add them with
`wrangler secret put`; the Worker itself never needs them.

## Worker runtime secrets

See [Configuration](configuration.md) for the full inventory, including client env vars and maintainer YAML.

Set with `wrangler secret put <NAME>` (or `.dev.vars` locally). None of these may appear in committed files, logs, or client-visible bundles — the SPA never needs them.

| Secret | Status | Source |
| --- | --- | --- |
| `GITHUB_CLIENT_ID` | required for GitHub sign-in | [GitHub OAuth Apps](https://github.com/settings/developers) → your app → Client ID |
| `GITHUB_CLIENT_SECRET` | required for GitHub sign-in | Same OAuth App → Generate a new client secret |
| `SESSION_SECRET` | required today | Generate it: `openssl rand -base64 32` (not obtained from a service) |
| `GITHUB_API_TOKEN` | required today | [Fine-grained token](https://github.com/settings/personal-access-tokens/new) (preferred): public repositories read-only + Contents, Issues, Pull requests read; or a classic token with `public_repo` |
| `ENCRYPTION_KEY` | reserved (M6) | Push payload encryption |
| `VAPID_PRIVATE_KEY` | reserved (M4+) | Web Push delivery; pair with `VITE_VAPID_PUBLIC_KEY` |
| `EMAIL_PROVIDER_KEY` | reserved (M5+) | Email delivery |

Local development keeps these in `src/worker/.dev.vars` (git-ignored):

```bash
# src/worker/.dev.vars
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
SESSION_SECRET=...
GITHUB_API_TOKEN=ghp_...   # required: all GitHub reads use GraphQL
```

Where the GitHub token lives:

| Context | Where to put it | How |
| --- | --- | --- |
| Local dev | `src/worker/.dev.vars` | `GITHUB_API_TOKEN=ghp_...` (git-ignored) |
| Production Worker | Cloudflare secret on `patchyard` | `wrangler secret put GITHUB_API_TOKEN` or Dashboard → Workers → `patchyard` → Settings → Variables and Secrets |
| CI / deploy | Not needed by `deploy.yml` | The secret is already attached to the Worker; only set it again if you rotate it |

One token is enough. Classic PATs need the `public_repo`/`read:user` scopes at most; fine-grained tokens need read access to public repository metadata. A GitHub Developer Program token works the same way. Remove obsolete tokens in GitHub settings when rotating.

## Guardrails

- Never print secrets in CI logs — the deploy workflows pass them only through `env:` blocks and `wrangler-action` inputs.
- No secret is ever exposed to the client: `VITE_*` variables are public by design and must stay limited to the public VAPID key and the optional API-origin override.
- Removing a secret from `.dev.vars` is enough to invalidate a local setup; rotating a production secret only requires `wrangler secret put` with the new value.
