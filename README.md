# Patchyard <img src="icon.svg" align="right" width="150" alt="Patchyard logo">

Patchyard is a filterable aggregator for unassigned security issues across open-source repositories. It indexes public tickets tagged for security hardening, advisory triage, and vulnerability fixes, making it straightforward for security engineers to discover, filter, and claim real-world issues awaiting contributors.

![Technology stack](https://i.icoziv.workers.dev/icons?i=typescript%2Cvite%2Cpwa%2Creactjs%2Ctanstack%2Cshadcnui%2Ctailwindcss%2Chono%2Cvalibot%2Csqlite%2Cworkers%2Cgraphql&t=dark&perline=17&gap=sm)

> [!WARNING]
> **Scope:** Patchyard is an aggregation and discovery index, not a vulnerability disclosure platform. Never submit unpatched zero-days or private embargoed advisories to public GitHub issues indexed here.

## Features

- **Unified Discovery:** Aggregates fragmented security issues and advisory feeds into a single searchable index.

- **Repository Health Signals:** Displays repository activity, maintenance metrics, and assignment status alongside each issue.

- **Watchlists & Notifications:** Track specific repositories, stacks, or labels and receive alerts when new unassigned issues drop.

- **Contributor Recognition:** Highlights verified security fixes and merged contributions across open-source projects.

- **Keyboard-First Interface:** Built with a dense, high-contrast layout and full keyboard navigation for fast triage.

- **Zero-Cost Infrastructure:** Designed to run completely free on Cloudflare's free tier and GitHub's free plan.

> [!NOTE]
> **Authentication & Privacy:** Sign in with a normal email and password or with GitHub (both handled by [Better Auth](https://better-auth.com)). GitHub OAuth requests only minimal read-only scopes (`read:user`, `user:email`) and never write access to your repositories, gists, or organizations. Passwords are hashed by Better Auth; provider tokens stay server-side, encrypted with `SESSION_SECRET`.

## Getting started

Ensure you have [Bun](https://bun.sh/) v1.4+ (package manager and runtime) and [uv](https://docs.astral.sh/uv/) (for the docs site). Wrangler and the rest of the toolchain come from `bun install`.

```bash
bun install        # install all workspaces
bun run db:migrate:local   # apply migrations to the local D1 database
bun run dev        # hooks + local D1 + Vite (SPA + Worker HMR, one origin)
bun run typecheck
bun run test
bun run build
bun run dev:local  # first-run bootstrap: install, hooks, migrate local D1, start dev
bun run dev:all    # app dev server + docs preview, both auto-refreshing
bun run ingest:local  # trigger all ingestion jobs once against the local worker (fills the feed)
bun run check      # CI-parity verification: install, migrate, lint, format, typecheck, test, build
```

Or just run everything with `bun run dev:local`. To verify a checkout the way CI does, use `bun run check` (see `scripts/dev.mjs --help`).

Every script also runs through npm if that is your habit — `npm run lint`, `npm run dev`, `npm run build`, `npm run wrangler:tail`, and so on. npm only executes `package.json` scripts; Bun remains the package manager and runtime, so install with `bun install` rather than `npm install`. See [Commands](docs/development/commands.md) for the full list.

The SPA serves a public landing page at `/`; the feed and filters live at `/feed`. Both work without an account.

Database migrations are applied with `bun run db:migrate:local` (or `npm run db:migrate:local`) for local development and `bun run db:migrate` for the remote database (requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the environment).

## Documentation

The production app runs at [https://patchyard.marcelopenas.workers.dev](https://patchyard.marcelopenas.workers.dev). Live docs are available at [https://marcelopenas.github.io/Patchyard/](https://marcelopenas.github.io/Patchyard/).

The docs site is plain Markdown rendered by [Zensical](https://zensical.org/), run through `uv` without a project:

```bash
uv tool run zensical serve   # live-reload preview at http://localhost:8000
uv tool run zensical build   # build static site into site/ (git-ignored)
```

Sources live in `docs/`, configuration in `zensical.toml`. The site covers local setup ([getting started](./docs/guides/getting-started.md)), the [feed and ingestion pipeline](./docs/guides/feed.md), the [design system](./docs/frontend/design-system.md), [testing strategy](./docs/development/testing.md), [technology stack](./docs/development/technology-stack.md), [deployment](./docs/deployment/workflow.md), [deploy your own](./docs/deployment/self-hosting.md), [configuration](./docs/deployment/configuration.md) and [directory structure](./docs/development/directory-structure.md). `docs.yml` deploys it to GitHub Pages on pushes to `main` that touch docs paths; it needs Pages enabled on the (public) repository and no secrets.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). Contributions use DCO sign-off, no CLA.

## License

[AGPL-3.0-or-later](./LICENSE). Network use triggers the source-sharing obligation, so hosted forks must stay open.

## Security

Please report vulnerabilities privately, see [SECURITY.md](./SECURITY.md).
