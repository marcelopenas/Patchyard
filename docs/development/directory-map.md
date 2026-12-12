---
icon: lucide/map
---

# Directory map

A quick visual map of the repository. For the full file-by-file reference, see [Directory structure](directory-structure.md).

```mermaid
treeView-beta
src/
  client/     React SPA (Vite)
  worker/     Hono API, cron jobs, notification delivery
  shared/     Valibot schemas, types, constants
migrations/   D1 SQL migrations (applied by CI/deploy)
scripts/      Repo tooling (dev.mjs: local dev bootstrap and --check verification)
docs/         Zensical documentation site (guides, development, deployment, backend, frontend, operations)
.github/      Workflows, CODEOWNERS, templates
```