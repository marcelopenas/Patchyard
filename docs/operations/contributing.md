---
icon: lucide/git-pull-request-create
---

# Contributing

Contributor guide for outside help. Patchyard is AGPL-3.0-or-later licensed; by contributing you agree your work ships under the same license.

## Getting started

1. Fork the repository.
2. Clone your fork:

   ```bash
   git clone https://github.com/<your-username>/oss-security-matchmaker.git
   cd oss-security-matchmaker
   ```

3. Install and run:

   ```bash
   bun run dev:local     # install + hooks + local D1 migrations + dev server
   # or: bun install && bun run db:migrate:local && bun run dev
   ```

   Requires Bun ≥ 1.4 (see [Getting started](../guides/getting-started.md)). `dev:local`
   installs the lefthook Git hooks, so lint, format, commit-message and pre-push checks
   run automatically.

   Open <http://localhost:5173>. See [Running locally](../guides/running-locally.md) for the full setup, including how to sign in with GitHub locally.

4. Before pushing, run the CI-parity check:

   ```bash
   bun run check    # or: npm run check
   ```

   Both `bun run <script>` and `npm run <script>` work for every script; installs
   stay on Bun (`bun install`), which owns `bun.lock`.

## Repository rules

- Branch per task: `<type>/<short-desc>` where `<type>` is one of `feature/`, `fix/`, `chore/`, `refactor/`, `docs/`, `test/`, `ci/` (kebab-case).
- Conventional Commits: lowercase type prefix (`feat:`, `fix:`, `chore:`, …), imperative subject, optional scope (`feat(client): …`).
- Sign off commits with the DCO (`git commit -s`); the PR template requires it.
- **Never commit directly to `main` (or any protected branch).** All changes go through PRs.
- Code of conduct and the AI-assisted contribution policy are enforced by CODEOWNERS; see [Directory structure](../development/directory-structure.md) for what lives where.

## What CI enforces

`.github/workflows/ci.yml` runs, in parallel: `bun run lint` (`oxlint .`) plus `bun run format:check` (`oxfmt --check .`), `bun run typecheck` (`tsc --noEmit` in all three workspaces), `bun run test` (vitest), and `migration-check` (every migration applied to a scratch sqlite3 database). `build` runs after the first three pass; the aggregate `ci` job is the single required status check. CI installs with `bun install --frozen-lockfile` on Bun 1.4.5. See [Workflows](../deployment/workflow.md).

## Good first issue labels

Use these when picking up or filing issues:

- `good-first-issue`
- `help-wanted`
- `hardening`

## Setup notes

- Add new features under `src/shared/` when both client and worker need the same schema or constant.
- Create a migration in `migrations/` following the D1 SQL schema; never edit an applied migration.
- Commit a `.github/security-help.yml` to a repository's default branch so maintainers' declared needs show up in the feed.
