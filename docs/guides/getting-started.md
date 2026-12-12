---
icon: lucide/play
---

# Getting started

How to get Patchyard running on your machine. A single Vite dev server hosts both the React SPA and the Cloudflare Worker (via `@cloudflare/vite-plugin`), backed by a local D1 database.

## Prerequisites

| Tool | Version | Used for |
| --- | --- | --- |
| Bun | ≥ 1.4.5 | Package manager and script runtime for every workspace |
| uv | any recent | Docs toolchain (Zensical) |
| Cloudflare account | optional | Only needed for deploys and remote D1; local development works offline |

Install Bun and uv with their official installers if you don't have them:

```bash
curl -fsSL https://bun.sh/install | bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

Wrangler and TypeScript come from `devDependencies`, so `bun install` provides the toolchain; a global install is optional.

Clone the repository and enter the directory:

```bash
git clone https://github.com/marcelopenas/Patchyard.git
cd Patchyard
```

## Install and run

One command does everything (install, Git hooks, local D1 migrations, start the dev server):

```bash
git clone <repo-url> && cd patchyard
bun run dev:local
```

Or run the steps manually:

```bash
bun install
bun run hooks:install
bun run db:migrate:local
bun run dev
```

Both `bun run <script>` and `npm run <script>` execute the same `package.json` scripts — use whichever you prefer (`npm run dev`, `npm run build`, `npm run lint`, `npm run wrangler:tail`, …). Keep installs on Bun: `bun install` maintains `bun.lock`; there is no npm lockfile.

This starts the Vite dev server at <http://localhost:5173> (HMR). The Cloudflare Vite plugin runs the Worker inside it, so `/`, `/feed` and `/api/*` share one origin:

- **SPA** — React with HMR; the landing page is `/` and the feed is `/feed`
- **Worker** — Hono API + cron registration, backed by local D1 via Miniflare

!!! tip "Verifying your checkout"

    `bun run check` runs the same steps CI does — install, hooks, local D1 migrations, then
    `lint`, `format:check`, `typecheck`, `test` and `build`. Useful before pushing. Skip the
    install with `bun scripts/dev.mjs --check --skip-install`.

### Development notes

- The Cloudflare Vite plugin runs the Worker and static assets in the same server as the SPA, so development matches production: one origin, `workerd`, and SPA fallback for deep links. `vite build` emits `dist/client/` and `dist/worker/`; production serves the SPA through the Worker's `[assets]` binding (only `/api/*` runs Worker code).
- The feed starts empty. With the dev server running, put a read-only `GITHUB_API_TOKEN` in `src/worker/.dev.vars` (GitHub GraphQL has no anonymous access) and run `bun run ingest:local` to trigger every job once. See [Feed and ingestion](feed.md).
- Local D1 state lives in `src/worker/.wrangler/state/` (git-ignored). Delete it to reset the local database, then re-run `bun run db:migrate:local`.
- Remote D1 (production) uses `bun run db:migrate`. It requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the environment, and targets the real database — use `--local` variants while developing.
- Sign-in supports GitHub OAuth and email/password (Better Auth). GitHub needs `GITHUB_CLIENT_ID` + `GITHUB_CLIENT_SECRET`; both methods need `SESSION_SECRET` (Better Auth secret) in `src/worker/.dev.vars`. Email/password works without GitHub credentials. Register the OAuth callback as `<APP_URL>/api/auth/callback/github`.
- [`.env.example`](../../.env.example) documents every environment variable this repository understands — client (`VITE_*`), Worker secrets and deploy vars — and where each one is consumed. `.env`, `.env.*` and `.dev.vars*` are all git-ignored; the example file is the only tracked one.

## Verify the checkout

```bash
bun run lint         # oxlint .          (or: npm run lint)
bun run format:check # oxfmt --check .   (or: npm run format:check)
bun run typecheck    # tsc --noEmit in shared, client, worker
bun run test         # vitest in shared, client, worker
bun run build        # Vite build (SPA + Worker) + worker dry-run deploy check
```

See [Commands](../development/commands.md) for the full script list, including the `wrangler:*` helpers.

## Documentation site

This site is built with [Zensical](https://zensical.org/), run as a standalone uv tool (no Python project or lockfile in the repo):

```bash
uv tool run zensical serve   # live-reload preview at http://localhost:8000
uv tool run zensical build   # build the static site into site/ (git-ignored)
```

Sources live in `docs/`; configuration is `zensical.toml`. Changes to `docs/` are picked up by `zensical serve` automatically.

## Deploying

Deploys happen through GitHub Actions (`deploy.yml` on push to `main`, `preview.yml` for same-repo PRs) with `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` secrets. Never deploy from a workstation. See the README's Deployment section for the full workflow matrix.
