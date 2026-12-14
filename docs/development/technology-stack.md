---
icon: lucide/laptop
---

# Technology Stack

Patchyard is a single Bun workspaces monorepo: a Vite/React SPA (`src/client`), a Hono API on a Cloudflare Worker (`src/worker`), shared Valibot schemas and types (`src/shared`), D1 SQL migrations (`migrations/`), and a Zensical documentation site (`docs/`). It is AGPL-3.0-or-later licensed.

| Layer           | Choice                                                                               |
| --------------- | ------------------------------------------------------------------------------------ |
| Frontend        | React 18 SPA, Vite 6, TanStack Router and Query                                      |
| UI              | shadcn/ui primitives (Radix), lucide-react icons, existing CSS design tokens         |
| Styling         | Tailwind CSS v4 utilities + legacy token CSS, self-hosted IBM Plex Sans/Mono (OFL)    |
| API             | Hono on a single Cloudflare Worker                                                   |
| Data            | D1 (SQLite); KV for API rate limits, response cache and GitHub budget tracking       |
| Validation      | Valibot, shared by client and Worker                                                 |
| Auth            | Better Auth: email/password + GitHub OAuth (`read:user`, `user:email`)               |
| Package manager | Bun 1.4 workspaces (`bun install`, `bun.lock`)                                        |
| Dev server      | Vite + `@cloudflare/vite-plugin` (Worker runs in `workerd`, one origin)               |
| Lint / format   | OXC (`oxlint`, `oxfmt`) + lefthook Git hooks                                         |
| Docs toolchain  | uv (Python 3.12) + Zensical                                                          |
| License         | AGPL-3.0-or-later                                                                    |

## Workspaces

| Workspace | Package | Purpose |
|-----------|---------|---------|
| `@patchyard/client` | `src/client/` | React SPA — landing page, feed, filters, drawers, dialogs, settings |
| `@patchyard/worker` | `src/worker/` | Hono API + cron — ingestion, auth, repos, saved bookmarks, notifications, settings |
| `@patchyard/shared` | `src/shared/` | Valibot schemas, domain types, constants shared by client and Worker |

## Key dependencies

| Dependency | Role |
|------------|------|
| React 18 | SPA UI layer |
| TanStack Router | Client-side routing with full type safety |
| TanStack Query | Server-state management, stale times and a persisted public query cache |
| TanStack Virtual | Virtualized feed rows for long lists (windowed table body) |
| Hono | Worker API framework |
| Better Auth | Email/password + GitHub OAuth, sessions and accounts |
| `@tanstack/react-query-persist-client` | Persists the public query cache in `localStorage` |
| Valibot | Schema validation shared across workspaces |
| Wrangler | Cloudflare Worker dev, deploy, and D1 migrations |
| Vite + VitePWA | Client build, HMR, and PWA service worker |
| @cloudflare/vite-plugin | Runs the Worker inside Vite for dev and build |
| Tailwind CSS v4 | Utility styling and theme bridge for shadcn/ui |
| shadcn/ui (Radix) | Accessible UI primitives (dialog, sheet, button, input, checkbox) |
| lucide-react | Icon library (`lucide-react`) |
| Vitest | Unit/integration tests in all three workspaces |
| OXC | Linter (`oxlint`) and formatter (`oxfmt`) |
| lefthook | Git hooks for lint, format, commit messages and pre-push checks |
| Bun | Package manager and script runtime (`bun.lock`) |

## License

AGPL-3.0-or-later. See [`LICENSE`](../../LICENSE).
