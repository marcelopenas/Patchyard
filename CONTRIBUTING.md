# Contributing to Patchyard

## Getting Started

1. Fork the repository.
2. Clone your fork locally:

   ```bash
   git clone https://github.com/<your-username>/oss-security-matchmaker.git
   cd oss-security-matchmaker
   ```

3. Install dependencies:

   ```bash
   bun install
   ```

4. Run the dev server:

   ```bash
   bun run dev
   ```

   The Vite dev server hosts both the SPA and the Worker at <http://localhost:5173>.

5. Optional: `bun run dev:local` installs the Git hooks and applies local D1 migrations first.

## Setup

The project uses **Vite** for the React SPA client and **Hono** for the Worker API. The shared layer contains Valibot schemas, TypeScript types, and constants.

- Add new features under `src/shared/`.
- Create a migration in `migrations/` following the D1 SQL schema.
- Commit `.github/security-help.yml` to the default branch so maintainers can see declared needs.

## Good First Issue Labels

Use these labels when reporting issues:

- `good-first-issue`
- `help-wanted`
- `hardening`

## Reporting & Review

All changes go through PRs. The CI pipeline runs lint, typecheck, tests, build, migration check, and bundle budget. Code of conduct and AI-assisted contribution policy are enforced by CODEOWNERS.
