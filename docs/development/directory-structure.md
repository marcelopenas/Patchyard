---
icon: lucide/folder-tree
---

# Directory structure

A top-to-bottom map of the repository, what each workspace contains, and where the build artifacts, docs toolchain and CI live. This is the authoritative reference — keep it in sync with the actual layout.

## Root

```text
.
├── AGENTS.md                         # Persistent AI-agent instructions (this repo's "constitution")
├── .oxlintrc.json                    # OXC linter config (`bun run lint`)
├── .oxfmtrc.json                     # OXC formatter config (`bun run format`)
├── lefthook.yml                      # Git hooks: lint/format staged files, commit-msg, pre-push
├── CODEOWNERS                        # GitHub code-owner rules for review routing
├── CONTRIBUTING.md                   # External contributor guide
├── LICENSE                           # AGPL-3.0-or-later
├── OSS Security Matchmaker Product and Technical Spec (v1).md  # Product spec (source of truth for features)
├── package.json                      # Bun workspaces root (scripts, dev deps, packageManager pin)
├── bun.lock                          # Lockfile (committed)
├── README.md                         # Human entry point (status, getting-started, build order)
├── SECURITY.md                       # Vulnerability disclosure
├── zensical.toml                     # Zensical docs-site config
├── .env.example                      # Documented env var inventory (client/worker/deploy)
├── .gitignore                        # .env, .env.*, .dev.vars*, build artifacts
├── .github/                          # Workflows, templates, CODEOWNERS
├── dist/                             # Build output (git-ignored) — client + worker assets
├── docs/                             # Zensical documentation source (this site)
├── migrations/                       # D1 SQL migrations (001_initial, 002_feed, 003_auth, …)
├── scripts/                          # Repo tooling (dev.mjs, ingest-local.mjs, check-commit-msg.mjs)
├── site/                             # Zensical build output (git-ignored)
├── src/                              # Application source (Bun workspaces)
│   ├── client/                       # @patchyard/client — React SPA (Vite)
│   ├── worker/                       # @patchyard/worker — Hono API + cron (Cloudflare Worker)
│   └── shared/                       # @patchyard/shared — Valibot schemas, types, constants
```

### Root config files worth knowing

| File | Purpose |
|------|---------|
| `.oxlintrc.json` / `.oxfmtrc.json` | OXC lint and format config; both run across the repo |
| `lefthook.yml` | Git hooks (pre-commit lint/format, commit-msg, pre-push checks) |
| `package.json` | Bun workspaces root; all cross-workspace scripts live here (`dev`, `test`, `check`, `build`, `db:migrate:local`, `ingest:local`, `wrangler:*`) and `packageManager` pins Bun 1.4.5. Every script is runnable with `bun run <script>` or `npm run <script>` |
| `zensical.toml` | Docs site config (nav, theme, markdown extensions) |
| `.env.example` | Every env var the repo understands, grouped by consumer (client `VITE_*`, Worker secrets, deploy vars). Neither Vite nor wrangler loads a bare root `.env` — this file documents where each section goes. |
| `.gitignore` | Covers `.env*`, `.dev.vars*`, `.wrangler/`, `dist/`, `site/`, `.cache/`, `node_modules/` |

---

## `src/client/` — React SPA (Vite)

```text
src/client/
├── index.html                    # Entry HTML (title, meta, PWA manifest)
├── package.json                  # Workspace config (React 18, TanStack, Tailwind, shadcn, Vitest)
├── components.json               # shadcn/ui config (aliases, style, Tailwind CSS entry)
├── tsconfig.json                 # Strict TS, moduleResolution: bundler
├── vite.config.ts                # Vite + PWA + Cloudflare plugin (Worker in-process)
├── vitest.config.ts              # Vitest + jsdom + Testing Library
├── public/
│   └── icon.svg                  # Favicon / PWA icon
├── src/
│   ├── main.tsx                  # Bootstrap (QueryClientProvider + RouterProvider)
│   ├── App.tsx                   # Root component (optional router prop for tests)
│   ├── styles.css                # Design tokens, Tailwind v4 entry, legacy component styles
│   ├── router.tsx                # TanStack Router tree + createAppRouter() factory
│   ├── api.ts                    # Typed fetch wrapper (adds x-patchyard-request header)
│   ├── vite-env.d.ts             # Vite env types (import.meta.env.VITE_*)
│   ├── components/               # Pure UI components
│   │   └── ui/                   # shadcn/ui primitives (button, dialog, sheet, input, …)
│   │   ├── FeedTable.tsx         # Virtualized feed rows (TanStack Virtual)
│   │   ├── FilterRail.tsx        # Sidebar filters (languages, complexity, license, ranges, health, kinds)
│   │   ├── HelpDialog.tsx        # Keyboard shortcuts (?)
│   │   ├── ItemDrawer.tsx        # Item detail + bookmark action (right drawer)
│   │   ├── NotificationsPanel.tsx# Bell dropdown with mark-all-read
│   │   └── Shell.tsx             # App shell: brand, nav, sidebar, shortcuts, outlets
│   ├── lib/
│   │   ├── auth-client.ts        # Better Auth React client (email/password + GitHub)
│   │   ├── format.ts             # Age/date/number formatting and labels
│   │   ├── queries.ts            # TanStack Query keys + fetchers (stale times, persisted cache)
│   │   └── shortcuts.ts          # Shared keyboard shortcut list (HelpDialog + Settings)
│   └── pages/                    # Route components
│       ├── LandingPage.tsx       # Public marketing page at `/`
│       ├── FeedPage.tsx          # Feed + filters at `/feed`
│       ├── AdvisoriesPage.tsx    # GitHub Security Advisories at `/advisories`
│       ├── RepoPage.tsx          # Repository detail at `/repos/:owner/:name`
│       ├── ProfilePage.tsx       # Contributor profile at `/profile/:login`
│       ├── WatchlistsPage.tsx    # Saved filter presets at `/watchlists`
│       ├── LeadsPage.tsx         # Saved bookmarks at `/leads`
│       ├── SignInPage.tsx        # GitHub + email/password sign-in at `/signin`
│       └── SettingsPage.tsx      # Account + push at `/settings`
```

### Client notes

- **No separate CSS-in-JS / styled-components** — everything is vanilla CSS with custom properties (`--accent`, `--row`, `--radius`, etc.) in `styles.css`. Dark mode via `prefers-color-scheme`.
- **Router factory** `createAppRouter()` lets tests render a fresh router instance (`src/client/src/App.test.tsx`).
- **PWA** via `vite-plugin-pwa`; service worker precaches static assets, `registerType: 'autoUpdate'`.
- **Build output**: `dist/client/` (SPA assets) and `dist/worker/` (Worker bundle + generated `wrangler.json`), produced by the Cloudflare Vite plugin.

---

## `src/worker/` — Hono API + scheduled handler (Cloudflare Worker)

```text
src/worker/
├── package.json                  # Workspace config (Hono, Valibot, Vitest)
├── tsconfig.json
├── wrangler.toml                 # Worker config (D1, KV, assets, crons, vars)
├── worker-configuration.d.ts     # Auto-generated Cloudflare bindings types
├── src/
│   ├── index.ts                  # Hono app + scheduled export
│   ├── api.ts                    # All routes (feed, auth, repos, presets, watchlists, saved bookmarks, notifications, settings, push, export/delete, health)
│   ├── app-env.ts                # AppBindings type (DB, KV, ASSETS, secrets, vars)
│   ├── lib/
│   │   ├── api-helpers.ts        # Small helpers (requireDb, requireUser, json)
│   │   ├── auth.ts               # Loads the application user from a Better Auth session
│   │   ├── better-auth.ts        # Better Auth config: D1, session/user field mapping, GitHub provider
│   │   ├── cache.ts              # KV response cache + Cache-Control helper
│   │   ├── declarations.ts       # Apply .github/security-help.yml to repos
│   │   ├── feed-query.ts         # Feed WHERE/ORDER/cursor builder (Valibot-validated filters)
│   │   ├── github.ts             # GitHubClient: GraphQL (search, advisories, files, health) + REST contributor count
│   │   ├── health.ts             # Repository health computation (median response, bus factor, etc.)
│   │   ├── ingest.ts             # Job rotation + per-job runners (issues, advisories, health, declared, matching)
│   │   ├── rate-limit.ts         # KV fixed-window API rate limiting
│   │   ├── rows.ts               # D1 row → domain mappers
│   │   └── store.ts              # upsertRepo, upsertItem
│   └── test/
│       ├── d1.ts                 # D1-compatible adapter over node:sqlite (applies all migrations/*.sql)
│       ├── api.test.ts           # Hono routes against real SQLite schema
│       ├── store.test.ts         # Repository metrics and complexity recomputation
```

### Worker notes

- **Single entry point** (`src/index.ts`) exports both `fetch` (Hono) and `scheduled` (cron) handlers.
- **D1 bindings** via `wrangler.toml`; local dev uses Miniflare (`src/worker/.wrangler/state/…`).
- **Auth**: Better Auth owns `/api/auth/*`; its models map onto `users`, `sessions`, `accounts` and `verifications` (`migrations/003_auth.sql`). `nodejs_compat` is enabled in `wrangler.toml` because Better Auth uses `node:crypto`.
- **Rate limits / cache**: `lib/rate-limit.ts` and `lib/cache.ts` use the `KV` binding; both fail open when KV is unavailable.
- **Secrets** (`GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, `GITHUB_API_TOKEN`, `ENCRYPTION_KEY`, `VAPID_PRIVATE_KEY`, `EMAIL_PROVIDER_KEY`) set with `wrangler secret put` or `.dev.vars` locally.
- **Assets** binding serves `dist/client/` in production; SPAs rewrite unknown paths to `index.html`, and the Worker also falls back to `ASSETS` for navigation requests.
- **Cron**: `0 * * * *` → `scheduled` handler refreshes the public KV cache, then runs one ingestion job per invocation (least-recently-run first, cursor in `ingest_state`).
- **Tests** use `src/worker/test/d1.ts` — a real SQLite schema with all migrations applied, not mocks.

---

## `src/shared/` — Valibot schemas, types, constants

```text
src/shared/
├── package.json                  # Workspace config (Valibot, Vitest)
├── tsconfig.json
├── src/
│   ├── index.ts                  # Public exports (schemas, types, constants)
│   ├── domain.ts                 # Core domain types (Repo, Item, Advisory, Lead, Health, etc.)
│   ├── metrics.ts                # Complexity (1–5) and popularity (0–100) formulas
│   ├── feed.ts                   # FeedFilter schema + parseFeedFilters / cursor encoding
│   ├── feed.test.ts              # Filter parsing, URL round-trips, invalid fallback
│   ├── health.ts                 # Health computation + state thresholds
│   ├── health.test.ts            # Thresholds, median, bus factor, external PR merge rate
│   └── security-help.ts          # Maintainer declaration schema (engagement, needs, difficulty hints)
│   └── security-help.test.ts     # Minimal/full valid files, defaults, bounds, regex
```

### Shared notes

- **Single source of truth** for validation: client and worker both import `@patchyard/shared`.
- **Valibot** for schema validation; no Zod, no custom validators.
- **No runtime deps** beyond Valibot — purely types + schemas.

---

## `migrations/` — D1 SQL migrations

```text
migrations/
├── 001_initial.sql               # Core tables: users, sessions, repos, items, advisories, saved bookmarks, presets, watchlists, notifications, ingest_state, settings
└── 002_feed.sql                  # Feed-specific: indexes, views, cursor helpers, advisory linking
```

- Applied in lexicographic order by CI, `bun run db:migrate:local`, `bun run db:migrate` and the test adapter (`d1.ts`).
- **Never edit an applied migration** — add a new file (`003_*.sql`).

---

## `scripts/` — Repo tooling

```text
scripts/
├── dev.mjs                       # Local dev bootstrap: install → hooks → migrate local D1 → start the dev server. Supports --check, --skip-install.
├── check-commit-msg.mjs          # Conventional Commits validator used by the commit-msg hook.
└── ingest-local.mjs              # Triggers every ingestion job once against local scheduled endpoint; prints before/after health stats.
```

- `bun run dev:local` → `bun scripts/dev.mjs`
- `bun run ingest:local` → `bun scripts/ingest-local.mjs`

---

## `.github/` — CI/CD and governance

```text
.github/
├── CODEOWNERS
├── ISSUE_TEMPLATE/
│   └── bug_report.yml
├── pull_request_template.md
└── workflows/
    ├── ci.yml                    # lint + typecheck + test + build on push/PR to main (GitHub-hosted runners)
    ├── deploy.yml                # wrangler deploy to production (on push to main)
    ├── preview.yml               # wrangler deploy to preview (on PR, GitHub-hosted)
    ├── docs.yml                  # uv tool run zensical build → GitHub Pages (on docs/ changes to main)
    └── security.yml              # CodeQL, dependency review, license check
```

### Runner policy

- **GitHub-hosted runners**: PR/branch CI (lint, tests, security scans) — untrusted code stays off self-hosted.
- **Self-hosted runners**: protected-branch jobs only (deploys) — production hosts.

---

## `docs/` — Zensical documentation site

```text
docs/
├── index.md                      # Landing (this page links here)
├── guides/                       # Getting started, running locally, using the app, feed/ingestion
├── development/                  # Architecture, commands, testing, technology stack, directory refs
├── deployment/                   # Workflows, environments, variables, secrets, Cloudflare setup
├── backend/                      # Edge functions, API endpoints
├── frontend/                     # Structure, pages, URLs, design system
└── operations/                   # Contributing, issues, security
```

- Preview: `uv tool run zensical serve` (http://localhost:8000)
- Build: `uv tool run zensical build` → `site/` (git-ignored)
- Deployed by `.github/workflows/docs.yml` to GitHub Pages.

---

## Build artifacts (git-ignored)

| Path | Produced by | Purpose |
|------|-------------|---------|
| `dist/` | `bun run build` | SPA assets (`dist/client/`) + Worker bundle and generated config (`dist/worker/`) |
| `site/` | `uv tool run zensical build` | Static docs site |
| `src/worker/.wrangler/` | Vite dev / `wrangler` | Local Miniflare state (D1, KV, cache, observability) |
| `.cache/` | Vite / OXC | Transpile / lint caches |

---

## Quick reference: where things live

| Looking for… | Go to |
|--------------|-------|
| Feed filter schema / cursor encoding | `src/shared/src/feed.ts` |
| Feed SQL builder | `src/worker/src/lib/feed-query.ts` |
| Ingestion job rotation | `src/worker/src/lib/ingest.ts` (constant `JOBS`) |
| Repository health computation | `src/shared/src/health.ts` + `src/worker/src/lib/health.ts` |
| GitHub GraphQL client | `src/worker/src/lib/github.ts` |
| Auth (Better Auth config, session → user) | `src/worker/src/lib/better-auth.ts`, `src/worker/src/lib/auth.ts` |
| SPA router + route tree | `src/client/src/router.tsx` |
| Feed UI (table, filters, drawer) | `src/client/src/components/FeedTable.tsx`, `FilterRail.tsx`, `ItemDrawer.tsx` |
| Landing page | `src/client/src/pages/LandingPage.tsx` |
| D1 schema | `migrations/001_initial.sql`, `002_feed.sql` |
| Local dev bootstrap | `scripts/dev.mjs` |
| Local ingestion trigger | `scripts/ingest-local.mjs` |
| Env var inventory | `.env.example` |
| CI pipeline | `.github/workflows/ci.yml` |
| Deploy pipeline | `.github/workflows/deploy.yml` |
| Docs config | `zensical.toml` |
