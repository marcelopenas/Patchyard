---
icon: lucide/terminal
---

# Running locally

The exact commands to boot Patchyard on a workstation, populate the local database and reset it. Prerequisites are in [Getting started](getting-started.md).

## One-command bootstrap

```bash
git clone <repo-url> && cd patchyard
bun run dev:local
```

`scripts/dev.mjs` does, in order:

1. `bun install` (skip with `--skip-install`)
2. `bun run hooks:install` — installs the lefthook Git hooks
3. `bun run db:migrate:local` — applies every file in `migrations/*.sql` to the local D1 database
4. Starts the Vite dev server at <http://localhost:5173>. The Cloudflare Vite plugin runs the Worker (Hono API, cron handler and static assets) inside the same server, so the SPA and API share one origin and one HMR session. Local D1 state lives in `src/worker/.wrangler/state/`.

For day-to-day work, `bun run dev` (or `npm run dev`) is the single command: it installs the hooks, applies pending local D1 migrations, then starts the same Vite/Worker server with HMR. Use `bun run dev:all` to run the app and the Zensical docs preview together; use `bun run dev:docs` for the docs alone (`http://localhost:8000`).

## CI-parity verification

```bash
bun run check            # install → hooks → local migrations → lint → format → typecheck → test → build
```

`scripts/dev.mjs --check` runs the same steps CI runs (`.github/workflows/ci.yml`), so a green local run implies a green PR check.

## Populating the feed

The feed starts empty. With the dev servers running:

```bash
bun run ingest:local
```

`scripts/ingest-local.mjs` calls `/cdn-cgi/local/scheduled` five times (one job per invocation, least-recently-run first) and prints the before/after `repos` and `items` counts from `GET /api/health`. Every ingestion job uses GitHub GraphQL, which has no anonymous access, so set `GITHUB_API_TOKEN` in `src/worker/.dev.vars` first; without it the GitHub jobs are skipped. The `health` job computes scores on its next pass.

`WORKER_URL` overrides the base URL if you run the dev server on a non-default port.

## Resetting local state

Local D1 state lives in `src/worker/.wrangler/state/` (git-ignored). Delete it and re-run `bun run db:migrate:local` to start over. Remote D1 (production) is never touched by local commands — `bun run db:migrate` requires `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` and targets the real database.

## Common problems

| Symptom | Cause | Fix |
| --- | --- | --- |
| Sign-in fails with an origin or 500 error | Missing `SESSION_SECRET` (Better Auth) | Add it to `src/worker/.dev.vars` and restart the dev server |
| "Continue with GitHub" fails | Missing `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`, or the callback is not `<APP_URL>/api/auth/callback/github` | Configure the GitHub OAuth App and `.dev.vars`; email/password sign-in works without GitHub |
| Empty feed, `repos: 0` | No ingestion job has completed | Run `bun run ingest:local`; check worker logs for rate-limit errors |
| Empty feed, `repos > 0` | Repos stored, no open security items yet | Wait for the next job rotation; check `GET /api/health` |
| `tsc`/`npm` not found | Dependencies not installed | `bun install`, then re-run |
