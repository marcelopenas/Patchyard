---
icon: lucide/rocket
---

# Patchyard

Patchyard (OSS Security Matchmaker) matches open-source projects that need security help with security engineers who want to contribute and earn verifiable recognition. It is a free, open-source web app: a dense, keyboard-friendly interface that unifies discovery, advisory feeds, repository health signals, watchlists, notifications and contributor recognition — running on Cloudflare's free tier.

!!! warning "Status"

    M2 (schema, ingestion, feed, filters and repository health) is complete.
    The API and SPA also ship auth, presets, watchlists, leads, claims, contributor
    profiles and in-app notifications. Remaining work
    (email/webhook delivery, automated verification, hardening) spans M3–M7.

## Pages

### Guides

- [Getting started](guides/getting-started.md) — prerequisites, install, and how to run the app and these docs locally.
- [Running locally](guides/running-locally.md) — the dev loop, local ingestion, resetting local state, common problems.
- [Using the app](guides/using-the-app.md) — pages, core flows (feed, claims, watchlists, notifications), data export/delete.
- [Feed and ingestion](guides/feed.md) — how GitHub data becomes the feed, the filter and cursor contract, and how to populate a local database.

### Development

- [Architecture](development/architecture.md) — layers, data flow and cross-cutting concerns.
- [Commands](development/commands.md) — every root script, grouped by purpose.
- [Testing](development/testing.md) — the current suite, and the remaining work on integration, coverage, mocks and interface (Playwright) tests.
- [Technology stack](development/technology-stack.md) — workspaces, dependencies, toolchain and license.
- [Directory structure](development/directory-structure.md) — top-to-bottom map of the repository and where things live.
- [Directory map](development/directory-map.md) — Mermaid tree view of the repository.

### Deployment

- [Deploy your own](deployment/self-hosting.md) — a complete Cloudflare + GitHub walkthrough, including secret generation.
- [Configuration](deployment/configuration.md) — every file, env var and secret that configures Patchyard, including maintainer YAML declarations.
- [Workflows](deployment/workflow.md) — the CI/CD matrix: triggers, runners, jobs, secrets.
- [Environments](deployment/environments.md) — local / preview / production, and the before-the-first-deploy checklist.
- [Variables](deployment/variables.md) — every environment variable, grouped by consumer.
- [Secrets](deployment/secrets.md) — GitHub Actions and Worker runtime secrets.
- [Cloudflare setup](deployment/cloudflare.md) — the Worker, D1, KV, assets binding and cron.

### Backend

- [Edge functions](backend/edge-functions.md) — the `fetch` and `scheduled` handlers, bindings and local emulation.
- [Endpoints](backend/endpoints.md) — the full `/api` route table.

### Frontend

- [Structure](frontend/structure.md) — client layout and how the pieces fit together.
- [Pages](frontend/pages.md) — the route table and the shell chrome.
- [URLs](frontend/urls.md) — routing, the feed query string and cursor pagination.
- [Design system](frontend/design-system.md) — the visual language, color and type tokens, layout rules, and scroll and accessibility behavior.

### Operations

- [Contributing](operations/contributing.md) — fork → PR, what CI enforces, good first issue labels.
- [Issues](operations/issues.md) — templates, triage labels and review routing.
- [Security](operations/security.md) — private vulnerability reporting and repo hardening.

## Repositories and key files

| Path | Purpose |
| --- | --- |
| `src/client/` | React SPA (Vite, TanStack) |
| `src/worker/` | Hono API + scheduled handler (Cloudflare Worker) |
| `src/shared/` | Valibot schemas, types, constants (`@patchyard/shared`) |
| `migrations/` | D1 SQL migrations |
| `zensical.toml` | Zensical configuration for this site |

## Quick commands

```bash
bun install          # install all workspaces
bun run dev          # Vite dev server (SPA + Worker, one origin)
bun run test             # shared + client + worker (vitest)
uv tool run zensical serve   # preview this documentation site
```

Every script also runs with `npm run <script>` (for example `npm run dev`, `npm run lint`, `npm run build`); installs stay on Bun. See [Commands](development/commands.md) for the full list. See [Getting started](guides/getting-started.md) for the full local setup.
