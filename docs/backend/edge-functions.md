---
icon: lucide/zap
---

# Edge functions

Patchyard's backend is a single Hono app designed to run at the edge — Cloudflare Workers in production, Miniflare locally. It exports two handlers from `src/worker/src/index.ts`.

## `fetch` — the HTTP API

All routes live under `/api/*` (see [Endpoints](endpoints.md)). The app is a standard Hono application with two layers on top:

- **Auth middleware** resolves the Better Auth session (`auth.api.getSession`) on every request and loads the application user from `users`. Methods are email/password and GitHub OAuth; GitHub tokens are stored by Better Auth in the `accounts` table and never exposed to the SPA. Anonymous requests to protected routes get `401`; GitHub sign-in is unavailable when its credentials are unset, while email/password sign-in still works.
- **CSRF guard**: mutating application endpoints require the `x-patchyard-request: 1` header in addition to the session cookie. The SPA's `api` client adds it automatically. Better Auth's `/api/auth/*` routes are exempt and protected by its own origin checks.
- **Rate limiting** (`src/worker/src/lib/rate-limit.ts`): a KV-backed fixed-window counter keyed by user id (600/min) or `CF-Connecting-IP` (120/min). Responses expose `RateLimit-*` headers and `429` + `Retry-After` when exhausted.
- **Response caching** (`src/worker/src/lib/cache.ts`): public read payloads (`/feed` for anonymous visitors, `/advisories`, `/repos/*`, `/health`) are cached in KV with short TTLs and `Cache-Control: public`. Authenticated feed requests bypass the shared cache because the `match` sort uses the viewer's languages.

Static assets are **not** served by the fetch handler — the `[assets]` binding (`dist/client/`) serves the SPA directly and rewrites unknown paths to `index.html`. For navigation requests the Worker also falls back to `ASSETS`, so deep links such as `/feed` work in dev and preview; the Worker only executes code for `/api/*` and that fallback.

## `scheduled` — cron ingestion

```toml
[triggers]
crons = ["0 */6 * * *"]
```

Each invocation runs **one** job, chosen least-recently-run first from `JOBS` (`src/worker/src/lib/ingest.ts`):

| Job | What it does |
| --- | --- |
| `issues` | Searches GitHub for open security-labelled issues (starts a fresh database populating) |
| `advisories` | Imports GitHub Security Advisories and links them to repos |
| `health` | Recomputes repository health |
| `declared` | Re-reads `.github/security-help.yml` for tracked repos and any `DECLARED_REPOS` entries |
| `matching` | Turns items matching a user's presets/watchlists into in-app notifications; reads D1 only |

Each job records its cursor and last-run timestamp in `ingest_state`, so the next invocation resumes where it stopped. In production this self-populates within a few invocations of deploy.

## Bindings

| Binding | Kind | Used for |
| --- | --- | --- |
| `DB` | D1 | All application tables |
| `KV` | KV | API rate-limit counters, public response cache, GitHub GraphQL budget snapshots |
| `ASSETS` | Static assets | Serving the built SPA |

Every GitHub job uses the GraphQL API. Without `GITHUB_API_TOKEN` all GitHub jobs (including `issues`, `advisories` and `declared`) are skipped with a warning; `matching` still runs because it reads D1 only. The client also snapshots `x-ratelimit-remaining` into KV and refuses to spend the last few points of the GraphQL/search budgets.

Secrets (`GITHUB_CLIENT_*`, `SESSION_SECRET`, `GITHUB_API_TOKEN`, …) are available on `c.env` only — never inlined into the client bundle. See [Secrets](../deployment/secrets.md).

## Local emulation

`wrangler dev` runs the Worker under Miniflare with a local D1 copy (`src/worker/.wrangler/state/`). `bun run dev` normally runs the Worker inside the Vite dev server; use `bun run dev:worker` for an isolated Worker on `:8787`. `bun run ingest:local` calls `/cdn-cgi/local/scheduled` five times to fire all five jobs; `bun run db:migrate:local` applies migrations first. Time-travel/manual cron triggering locally goes through the same `scheduled` export, so what runs locally is what runs in production.
