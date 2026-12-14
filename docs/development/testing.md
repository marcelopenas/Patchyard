---
icon: lucide/flask-conical
---

# Testing

How Patchyard is tested today, and the plan for the remaining layers (a `workerd` integration pool, coverage, HTTP mocks and interface/e2e tests).

## Conventions

- **One runner**: Vitest 5 in every workspace (`@patchyard/shared`, `@patchyard/client`, `@patchyard/worker`). No Jest, no test runner split.
- **Test placement**: unit tests sit next to the code they cover (`src/**/*.test.ts`); Worker API and database fixtures live in `src/worker/test/`. Both are picked up by the default Vitest glob.
- **No mocks in unit tests** where a real value is cheap: Valibot schemas validate real inputs; Hono apps answer `app.request()` in-process.
- **CI gates**: `.github/workflows/ci.yml` runs `bun run test` on every push to `main` and on every PR; it is a required check via the aggregate `ci` job.

## Current suite

| Workspace | File | What it covers |
| --- | --- | --- |
| `shared` | `src/shared/src/security-help.test.ts` | Valibot schema for the maintainer `.github/security-help.yml` (spec §5.5): minimal/full valid files, defaults, engagement enum, kebab-case needs, difficulty bounds, issue number validation, login regex |
| `shared` | `src/shared/src/feed.test.ts` | Feed filter parsing, URL round-trips, invalid input fallback and cursor encoding/decoding |
| `shared` | `src/shared/src/metrics.test.ts` | Complexity (1–5) and popularity (0–100) formulas |
| `shared` | `src/shared/src/health.test.ts` | Health thresholds, median response, bus factor, external PR merge rate and state derivation |
| `worker` | `src/worker/test/store.test.ts` | Repository metric storage and item complexity recomputation |
| `worker` | `src/worker/test/api.test.ts` | Hono routes against a real SQLite schema: feed filters, sorts, cursor pagination, repository/advisory lookups, Better Auth email/password sign-up/sign-in/sign-out, CSRF header, KV rate-limit headers and response caching, presets, bookmark save/remove and item state, public profile privacy and maintainer declarations |
| `worker` | `src/worker/src/lib/health.test.ts` | Repository health computation from GitHub metadata |
| `worker` | `src/worker/src/lib/github.test.ts` | GraphQL mapping for repositories, issues and advisories; token requirement; KV budget short-circuit |
| `worker` | `src/worker/src/lib/rate-limit.test.ts` | KV fixed-window limits, per-identity isolation and fail-open behaviour |
| `client` | `src/client/src/App.test.tsx` | Testing Library + jsdom: landing page at `/`, feed at `/feed`, keyboard help dialog, URL filter round-trip, keyboard save, item drawer and bookmark action |

The Worker suite runs against `src/worker/test/d1.ts`, a D1-compatible adapter over Node's built-in `node:sqlite` that applies every file in `migrations/` in order. It is a real schema and real SQL — not hand-mocked query results — without requiring a `workerd` runtime in unit tests.

Run them:

```bash
bun run test                              # all workspaces
bun --filter @patchyard/shared run test
bun --filter @patchyard/client run test
bun --filter @patchyard/worker run test
```

## Planned additions

Everything in this section is **planned, not implemented**, except where noted. Each item states the tooling and where it plugs in.

### Integration tests (Worker + D1)

- **Today**: `src/worker/test/d1.ts` implements the D1 binding over `node:sqlite` and applies `migrations/*.sql` in order, so API tests exercise the real schema. This covers feed queries, bookmark saves, sessions and maintainer declarations.
- **Next**: move the same suite to `@cloudflare/vitest-pool-workers` (or Miniflare) so the Worker runs inside `workerd` with in-memory D1, KV and cache bindings. Keep the SQL fixtures; change only the binding factory.
- **Targets still missing**: cron/ingestion handlers end to end and full GraphQL ingestion runs (unit coverage exists for the client and budget guard).
- **CI**: a new `integration` job (or a `vitest --project integration` flag) running alongside `test` once the `workerd` pool lands.

### Code coverage

- **Tooling**: `@vitest/coverage-v8` (no extra runtime, built for Vitest).
- **Configuration**: coverage thresholds in each workspace's `vitest.config.ts` — start at 80% lines/functions/branches/statements for `shared` (pure logic, cheapest to cover fully), then raise worker and client as suites grow. Fail the build below threshold rather than report-and-continue.
- **CI**: `vitest run --coverage` in the `test` job; publish the HTML report as a workflow artifact. Uploading to an external coverage service (e.g. Codecov) is optional and needs its own token — decide before adding.

### Mocks (external HTTP APIs)

- **Tooling**: [MSW](https://mswjs.io/) for GitHub GraphQL responses. It intercepts at the network layer, so tests exercise real `fetch` code paths instead of stubbed modules.
- **Where**: the ingestion job (M2) that reads advisory feeds and repository health signals from the GitHub API. Response fixtures (sanitized, committed under `src/worker/test/fixtures/`) keep tests deterministic and offline.
- **Boundaries**: `vi.mock` only for module boundaries that MSW cannot reach (e.g. time/timers via `vi.useFakeTimers` for cron schedules, crypto for token generation). Do not mock the database — see integration tests.
- **Client**: if SPA tests start asserting API error states, MSW handles those from the browser side of jsdom as well.

### Interface / end-to-end tests (Playwright)

- **Tooling**: `@playwright/test` (Chromium first; Firefox/WebKit added after the suite stabilizes).
- **Harness**: `playwright.config.ts` with `webServer` starting `bun run dev` — or `vite preview` against the production client build — so CI and local runs use the same path.
- **Coverage targets**: feed renders from a seeded API, filter state round-trips through the URL (query params are the app's source of truth), keyboard shortcuts (`?` help, `j`/`k` navigation, `s` save bookmark), item drawer open/close, focus trapping.
- **Accessibility**: `@axe-core/playwright` assertions on the feed and item drawer; the interface is keyboard-first by design, so a11y regressions are product bugs.
- **CI**: separate `e2e` job, `playwright install --with-deps chromium`, artifacts (trace, screenshots) uploaded on failure. Runs after `build`; not yet a required check.

### Contract tests (client ↔ worker)

- **Tooling**: Hono's RPC client (`hc<AppType>`) gives the SPA end-to-end types derived from the Worker's route definitions, so client and Worker cannot drift silently; a typecheck-only test asserts the app's `AppType` is exported and the client can construct `hc<AppType>()`.
- **Runtime boundary**: shared Valibot schemas already validate payloads on both sides of the wire — keep request/response bodies schema-inferred, not hand-typed.

## Choosing the right layer

| Question | Layer |
| --- | --- |
| Does this function compute the right value? | Unit (`shared`, pure helpers) |
| Does the API behave correctly against the real schema? | Integration (`node:sqlite` today, `workerd` next) |
| Does the UI render and respond? | Component (`client`, Testing Library) |
| Does the whole flow work for a user in a browser? | Interface/e2e (`Playwright`) |
| Can client and worker talk after either changes? | Contract (`hc<AppType>` typecheck) + shared schemas |

## Not planned

- Snapshot testing of the whole SPA shell — too brittle to carry signal at this stage.
- Mocking D1 in unit tests — prefer the integration layer.
- Coverage as a badge before it is enforced — report only what CI gates on.
