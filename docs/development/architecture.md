---
icon: lucide/network
---

# Architecture

Patchyard is one Bun workspaces monorepo with three packages plus migrations, docs and CI. This page is the 30,000-foot view; [Directory structure](directory-structure.md) is the file-by-file reference and [Directory map](directory-map.md) is the visual tree.

## Layers

| Layer | Package | Responsibility |
| --- | --- | --- |
| SPA | `@patchyard/client` | React + Vite app: landing, feed, filters, drawers, dialogs, settings. Talks to `/api/*` |
| API | `@patchyard/worker` | Hono app on a Cloudflare Worker: auth, feed, repos, presets, watchlists, saved bookmarks, notifications, settings, push, export/delete, health; plus the `scheduled` (cron) handler |
| Shared | `@patchyard/shared` | Valibot schemas, domain types, constants imported by **both** sides so client and worker cannot drift |
| Data | `migrations/` | D1 SQL migrations, applied in lexicographic order |

## Request flow

```mermaid
flowchart LR
  GitHub[GitHub GraphQL] -->|hourly cache + rotating ingestion| Worker[Cloudflare Worker]
  Worker --> D1[(D1 SQLite)]
  SPA[React SPA] -->|/api/* + session cookie| Worker
  Worker -->|ASSETS binding| SPA
```

1. **Ingestion.** The `scheduled` handler (`0 * * * *`) refreshes the public cache, then runs one ingestion job per invocation, least-recently-run first, resuming via cursors in `ingest_state`. The five jobs rotate about every five hours; GitHub searches are paced for the 30/minute search limit. Jobs: `issues`, `advisories`, `health`, `declared`, `matching`. Every job uses GitHub GraphQL, which has no anonymous access: set `GITHUB_API_TOKEN` (read-only) or the GitHub jobs are skipped.
2. **Storage.** D1 (`DB` binding) holds repos, items, advisories, saved bookmarks, sessions, notifications, settings and the like. KV stores API rate-limit counters, the public response cache and GitHub GraphQL budget snapshots.
3. **Serving.** The Cloudflare Vite plugin builds the SPA to `dist/client/` and the Worker to `dist/worker/`; the Worker's `[assets]` binding serves the SPA with SPA fallback (plus a Worker fallback for navigation requests); only `/api/*` runs Worker code.
4. **Validation.** Every request/response body is schema-inferred from `@patchyard/shared` — invalid feed filters fail `400` instead of being silently ignored.

## Cross-cutting concerns

- **Auth.** [Better Auth](https://better-auth.com) provides both GitHub OAuth (`read:user`, `user:email`) and email/password accounts. Its `user`, `session`, `account` and `verification` models are mapped onto the existing `users`, `sessions`, `accounts` and `verifications` tables (migration `003_auth.sql`); `SESSION_SECRET` signs cookies and OAuth state. Mutating application endpoints additionally require the `x-patchyard-request: 1` header (CSRF), which the SPA's `api` client adds automatically.
- **Trust ranking.** Items carry `provenance` (`declared` → `detected`); the `match` sort orders by provenance, then freshness. The order is identical for every visitor and never depends on an account. Metadata only — Patchyard never stores vulnerability details or report contents.
- **Health.** Computed from GitHub metadata and cached as JSON on `repos.health_json`; thresholds live in `src/shared/src/health.ts` and are shared by worker and client.
- **Rate limits.** KV fixed-window counters per identity: 120 requests/minute anonymously, 600/minute signed in. `429` responses carry `Retry-After`. Anonymous data reads are cache-only and never hit D1; a cache miss returns `401`.
- **Caching.** Public API reads are cached in KV with 1–2 hour TTLs (`X-Cache`, `Cache-Control`) and refreshed hourly; signed-in requests populate the cache. The SPA also persists TanStack Query's public cache in `localStorage` and keeps private queries (`me`, presets, watchlists, …) out of it.
- **PWA.** `vite-plugin-pwa` precaches static assets with `registerType: 'autoUpdate'`.

## Where to read next

- [Feed and ingestion](../guides/feed.md) — pipeline, data model, filter/cursor contract
- [Endpoints](../backend/endpoints.md) — full API surface
- [Edge functions](../backend/edge-functions.md) — Worker runtime, cron, bindings
- [Frontend structure](../frontend/structure.md) — client layout and components
- [Testing](testing.md) — suite layout and planned layers
