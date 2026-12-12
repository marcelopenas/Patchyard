---
icon: lucide/cloud
---

# Cloudflare setup

Patchyard deploys as a single Cloudflare Worker (`patchyard`) with a static-assets binding that serves the React SPA. Configuration lives in `src/worker/wrangler.toml`; the Cloudflare Vite plugin reads it and emits the deployable config to `dist/worker/wrangler.json`. Values ship as placeholders until the first deploy (see [Before the first deploy](environments.md#before-the-first-deploy)).

## Worker

```toml
name = "patchyard"
compatibility_date = "2024-11-01"
compatibility_flags = ["nodejs_compat"]
main = "src/index.ts"
account_id = "YOUR_CLOUDFLARE_ACCOUNT_ID"
```

`src/index.ts` exports both the `fetch` handler (the Hono API mounted at `/api/*`) and the `scheduled` handler (cron ingestion). Deploys use the top-level environment; production `APP_URL` is passed at deploy time with `--var`.

`nodejs_compat` is required: Better Auth imports `node:crypto` for password hashing and cookie signing.

## Bindings

| Binding | Kind | Configuration | Purpose |
| --- | --- | --- | --- |
| `DB` | D1 database | `database_name = "patchyard"`, `migrations_dir = "../../migrations"` | All tables (repos, items, claims, sessions, notifications, …) |
| `KV` | KV namespace | binding `KV` | API rate-limit counters, public response cache, GitHub GraphQL budget snapshots |
| `ASSETS` | Static assets | `directory = "../../dist/client"`, `not_found_handling = "single-page-application"` | Serves the built SPA; unknown paths rewrite to `index.html` |

The plugin rewrites `directory` to `../client` and `main` to the bundled `index.js` in `dist/worker/wrangler.json`, so deploy from that directory. Only `/api/*` and navigation fallback run Worker code — everything else is served from the assets binding after `bun run build`.

## Migrations

`migrations/` holds plain `.sql` files applied in lexicographic order by CI (`migration-check`), `bun run db:migrate:local` (local D1 via Miniflare), `bun run db:migrate` (remote D1) and the test adapter (`src/worker/test/d1.ts`). Migrations are never edited after being applied — add a new file. Deploy order matters: `deploy.yml` applies migrations **before** `wrangler deploy`, so the schema never lags the code.

## Cron

```toml
[triggers]
crons = ["0 * * * *"]
```

Cloudflare **Cron Triggers** invoke the Worker's `scheduled()` handler every hour: it refreshes the
public KV cache and runs one ingestion job, chosen least-recently-run first (`ingest_state` keeps the
cursor). Cron invocations have a 15-minute wall-clock limit; the paced issues job takes about two
minutes. Five jobs rotate hourly, so each source
refreshes about every five hours; the issues job paces GitHub searches to stay under the search
rate limit.

## Local development

`bun run dev` starts the Vite dev server (`:5173`) with the Worker running inside it through `@cloudflare/vite-plugin` — same origin, `workerd`, HMR for both SPA and Worker. Miniflare uses a local D1 copy under `src/worker/.wrangler/state/` (git-ignored — delete it to reset). Use `bun run dev:worker` only when you need an isolated Worker on `:8787`. Migrations must be applied locally first (`bun run db:migrate:local`, done automatically by `bun run dev:local`). Remote D1 is only touched by `bun run db:migrate`, which requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` — do not run it casually against production.

## Build and preview

`bun run build` runs `vite build`, which emits `dist/client/` (SPA, PWA assets) and `dist/worker/` (`index.js` plus the generated `wrangler.json`). `bun run preview` serves that production bundle locally through the plugin. Deploys use the generated config directly:

```bash
wrangler deploy --config dist/worker/wrangler.json --var APP_URL:https://patchyard.marcelopenas.workers.dev
```

Deploying the top-level (default) environment keeps the worker name `patchyard` and its D1/KV bindings. Do not build with `CLOUDFLARE_ENV=production` — the generated config then flattens to `patchyard-production` and drops the top-level bindings.
