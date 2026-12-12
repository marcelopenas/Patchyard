---
icon: lucide/square-terminal
---

# Commands

Every command worth knowing, grouped by what it does. Run root scripts from the repository root; workspace-scoped scripts run with `bun --filter @patchyard/<name> run <script>`.

## Command runner

Scripts are declared in `package.json` and can be run with either runner:

```bash
bun run lint      # Bun: also the package manager and runtime
npm run lint      # npm: just executes the script, same result
```

npm does **not** replace Bun here: installs still go through `bun install` (the lockfile is `bun.lock`), and scripts that need the toolchain resolve `oxlint`, `oxfmt`, `vite`, `vitest` and `wrangler` from `node_modules`. `npm run` is simply a supported alias for people who prefer it. `bun install`, `bun run` and `bun scripts/*.mjs` are the canonical paths; `npm install` is not supported (no npm lockfile is maintained).

## Local development

| Command | What it does |
| --- | --- |
| `bun run dev` | One command: hooks + local D1 migrations + Vite with the Worker in-process (`:5173`, HMR) |
| `bun run dev:client` | Vite dev server (SPA + Worker via the Cloudflare plugin) |
| `bun run dev:worker` | `wrangler dev` for the Worker alone (`:8787`) |
| `bun run dev:local` | First-run bootstrap: install → hooks → local D1 migrations → dev server (`scripts/dev.mjs`) |
| `bun run dev:docs` | Zensical docs preview with auto-rebuild (`:8000`) |
| `bun run dev:all` | App dev server + docs preview together, both auto-refreshing |
| `bun run preview` | Build, then preview the production Worker bundle locally |
| `bun run ingest:local` | Trigger all five ingestion jobs once against local D1 (`scripts/ingest-local.mjs`) |
| `bun run db:migrate:local` | Apply `migrations/*.sql` to the local D1 |
| `bun run db:migrate` | Apply `migrations/*.sql` to the remote D1 — requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` |
| `bun run hooks:install` | Install the lefthook Git hooks (`lefthook install`) |

## Wrangler

| Command | What it does |
| --- | --- |
| `bun run wrangler:dev` | Isolated Worker on `:8787` (`wrangler dev`), useful when debugging the Worker without the SPA |
| `bun run wrangler:tail` | Stream production logs (`wrangler tail`) |
| `bun run wrangler:upload` | Upload a Worker version from `dist/worker` without deploying (`wrangler versions upload`) |
| `bun run wrangler:deploy` | Alias of `bun run deploy` — deploy `dist/worker/wrangler.json` to production |
| `bun run db:migrate` / `db:migrate:local` | Remote / local D1 migrations |

All of the above also work as `npm run <script>`.

## Verification

| Command | What it does |
| --- | --- |
| `bun run check` | Same steps as CI: install → hooks → local migrations → lint → format → typecheck → test → build (`scripts/dev.mjs --check`; add `--skip-install` to skip the install) |
| `bun run lint` | `oxlint .` — OXC linter |
| `bun run lint:fix` | `oxlint --fix .` |
| `bun run format` | `oxfmt .` — OXC formatter, writes in place |
| `bun run format:check` | `oxfmt --check .` — fails on unformatted files |
| `bun run typecheck` | `tsc --noEmit` in shared, client, worker (in that order) |
| `bun run test` | Vitest in shared, client, worker |
| `bun run build` | Vite build (SPA + Worker bundle into `dist/`) then the Worker dry-run deploy check |

## Deployment

| Command | What it does |
| --- | --- |
| `bun run deploy` | Deploy `dist/worker/wrangler.json` to production with `APP_URL=https://patchyard.marcelopenas.workers.dev`. **Never run directly from a workstation**; deploys go through `deploy.yml` (see [Workflows](../deployment/workflow.md)) |
| `bun run build:client` / `bun run build:worker` | Individual halves of the build |
| `bun run clean` | Remove `node_modules`, `dist`, `.wrangler` and `src/worker/.wrangler` |

## Git hooks

`bun run hooks:install` (also run by `dev:local` and by the `check` bootstrap) installs [lefthook](https://lefthook.dev) hooks configured in `lefthook.yml`:

| Hook | Runs |
| --- | --- |
| `pre-commit` | `oxlint --fix` + `oxfmt` on staged files (re-stages fixes) |
| `commit-msg` | `scripts/check-commit-msg.mjs` — Conventional Commits validation |
| `pre-push` | `bun run typecheck` and `bun run test` in parallel |

Bypass a hook only when justified: `git commit --no-verify` (documented reason in the PR).

## Documentation

| Command | What it does |
| --- | --- |
| `uv tool run zensical serve` | Live-reload docs preview at <http://localhost:8000> |
| `uv tool run zensical build` | Build the static site into `site/` (git-ignored); `docs.yml` publishes it to GitHub Pages |
