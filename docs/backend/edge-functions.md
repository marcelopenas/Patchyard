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
- **Anonymous reads are cache-only.** Public GETs (`/feed`, `/advisories`, `/repos/*`, `/users/*`, `/health`) read KV for signed-out visitors and return `401` on a miss instead of querying D1. Signed-in requests can query D1 and refresh the public cache.
- **Response caching** (`src/worker/src/lib/cache.ts`): public payloads are stored in KV with `Cache-Control: public` and 1–2 hour TTLs. The hourly `warmPublicCache` job (`src/worker/src/lib/warm-cache.ts`) refreshes the default feed, advisories and health entries. Authenticated feed requests with `sort=match` stay private because ranking uses the viewer's languages; other sorts also populate the public cache.

Static assets are **not** served by the fetch handler — the `[assets]` binding (`dist/client/`) serves the SPA directly and rewrites unknown paths to `index.html`. For navigation requests the Worker also falls back to `ASSETS`, so deep links such as `/feed` work in dev and preview; the Worker only executes code for `/api/*` and that fallback.

## `scheduled` — cron ingestion

```toml
[triggers]
crons = ["0 * * * *"]
```

Each hourly invocation first refreshes the public cache, then runs **one** ingestion job, chosen
least-recently-run first from `JOBS` (`src/worker/src/lib/ingest.ts`). Five jobs rotate hourly, so
each source refreshes about every five hours. The issues job paces GitHub searches at roughly
27/minute to stay under the 30/minute search limit.

| Job | What it does |
| --- | --- |
| `issues` | Searches GitHub for open security-labelled issues (starts a fresh database populating), paced for GitHub search limits |
| `advisories` | Imports GitHub Security Advisories and links them to repos |
| `health` | Recomputes repository health |
| `declared` | Re-reads `.github/security-help.yml` for tracked repos and any `DECLARED_REPOS` entries |
| `matching` | Turns items matching a user's presets/watchlists into in-app notifications; reads D1 only |

Each job records its cursor and last-run timestamp in `ingest_state`, so the next invocation resumes where it stopped. A fresh production deployment self-populates over roughly one five-hour cycle after the first cron.

### Scheduling service and limits

The scheduler is **Cloudflare Cron Triggers** configured under `[triggers] crons` in `wrangler.toml`; it invokes the Worker's `scheduled()` handler directly. There is no external cron service, queue or Durable Object involved. Cron triggers run in UTC.

- **24 invocations/day** at `0 * * * *`; each invocation warms the KV cache and runs one ingestion job.
- **15-minute wall-clock limit** per Cron Trigger invocation. The slowest job is `issues`: up to 50 paced searches at ~2.2 s spacing (~110 s), well inside the limit. `ctx.waitUntil()` tasks settle before the invocation completes.
- **GitHub limits:** GraphQL has 5,000 points/hour; search is capped at 30 requests/minute, so the issues job paces requests at roughly 27/minute; REST core has 5,000 requests/hour and is used once per repository for contributor counts. KV stores budget snapshots and the client refuses to spend the last five points.
- **Cloudflare usage:** 24 scheduled invocations/day plus D1 and KV operations, comfortably within the free tier.

Local runs use the same handler through `curl http://localhost:8787/cdn-cgi/local/scheduled` or `bun run ingest:local`. In production, past runs are visible under **Workers → patchyard → Settings → Trigger Events**, and logs under Workers Logs.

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
