---
icon: lucide/workflow
---

# CI/CD workflows

All workflows run on **GitHub-hosted runners** (`ubuntu-latest`). Fork PRs receive `ci.yml` only — no secrets, no `pull_request_target`. Every workflow declares an explicit, least-privilege `permissions:` block and pins its actions by version tag.

## Workflow matrix

| Workflow       | Trigger                                  | Runner                                  | Purpose                                                                                                     | Required secrets                                                                |
| -------------- | ---------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `ci.yml`       | push to `main`, PRs                      | GitHub-hosted                           | Lint + format (oxlint/oxfmt), typecheck, tests, build, migration SQL validation against a scratch database, aggregate `ci` job (single required check) | none                                                                            |
| `security.yml` | PRs, push to `main`, weekly              | GitHub-hosted                           | CodeQL, dependency review, AGPL-compatible license check                                                    | none                                                                            |
| `deploy.yml`   | push to `main`                           | GitHub-hosted, `production` environment | D1 migrations, then `wrangler deploy`                                                                       | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (production environment)        |
| `preview.yml`  | same-repo PRs                            | GitHub-hosted, `preview` environment    | `wrangler versions upload` against a preview D1 database                                                    | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (preview environment)           |
| `docs.yml`     | push to `main` (docs paths only), manual | GitHub-hosted                           | Builds the Zensical docs site and deploys it to GitHub Pages                                                | none (uses the built-in `GITHUB_TOKEN`; repo must be public with Pages enabled) |

## Job-level detail

### `ci.yml`

`lint` (which also runs `format:check`), `typecheck`, `test` and `migration-check` run in parallel; `build` needs the first three; the aggregate `ci` job needs all four plus `migration-check` and is the single required status check for branch protection. `migration-check` applies every file in `migrations/*.sql` to a throwaway `sqlite3` database in lexicographic order, so a broken migration fails the PR before it can reach `main`.

### `deploy.yml`

On push to `main`: checks out, installs with `bun install --frozen-lockfile` on Bun 1.4.5, builds the SPA and Worker (`bun run build`), applies remote D1 migrations with `bun run db:migrate`, then deploys with `cloudflare/wrangler-action@v3` from `dist/worker` using the generated `wrangler.json` (`deploy --var APP_URL:${{ env.APP_URL }}`, from the `APP_URL` repository/environment variable). The `concurrency` group is `deploy-production` with `cancel-in-progress: false` — a deploy is never interrupted mid-flight.

### `preview.yml`

Triggers only for PRs from the **same repository** (never forks) and only in the `preview` GitHub Environment. Builds the Worker bundle and uploads a version with `wrangler versions upload` from `dist/worker` rather than deploying to production.

### `docs.yml`

Builds `uv tool run zensical build --clean` and publishes `site/` to GitHub Pages. Triggered by pushes to `main` touching `docs/**`, `zensical.toml` or the workflow itself; also manually via `workflow_dispatch`. `setup-uv` caches the tool environment, so the Zensical download is reused across runs.

### `security.yml`

CodeQL on every PR/push and weekly (JavaScript/TypeScript), dependency review on PRs, and a license check that only allows AGPL-compatible licenses in production dependencies.

## Concurrency and protection

- Deploy jobs use `cancel-in-progress: false`; CI/docs jobs use `cancel-in-progress: true` to keep feedback fast.
- Self-hosted runners on production hosts are reserved for protected-branch deploy jobs; PR and branch CI always runs on GitHub-hosted runners because the code is untrusted.

See [Environments](environments.md) for how `production` and `preview` are wired up, and [Before the first deploy](environments.md#before-the-first-deploy) for the setup checklist.
