---
icon: lucide/link-2
---

# URLs

How the app decides what a URL means. URLs are a source of truth, not an afterthought: the feed's full state lives in the query string, and round-trips are covered by tests (`src/shared/src/feed.test.ts`).

## Routes

| URL | Meaning |
| --- | --- |
| `/` | Public landing page |
| `/feed` | Feed; every filter is a query parameter (see below) |
| `/advisories` | Advisory feed |
| `/leads`, `/watchlists`, `/settings` | Signed-in areas |
| `/repos/:owner/:name` | Repository detail (dynamic segments) |
| `/u/:login` | Public contributor profile |

Routes are declared once in `src/client/src/router.tsx` with TanStack Router; `$`-prefixed segments are dynamic params.

## Feed query parameters

`GET /api/feed` accepts the filters below; the SPA serializes the same set into `/feed`'s query string. Values are validated by `FeedFiltersSchema` in `src/shared/src/feed.ts` — invalid input falls back to defaults in the URL parser, but the API rejects invalid values with `400 {"error":"Invalid feed filters"}` so stale links surface instead of showing a misleading feed.

| Parameter | Type | Default |
| --- | --- | --- |
| `q` | string ≤ 200 | empty |
| `languages`, `kinds` | comma-separated | empty |
| `provenance` | `all` \| `declared` \| `detected` | `all` |
| `starsMin` / `starsMax` | integer ≥ 0 | `0` / none |
| `popularityMin` / `popularityMax` | `0`–`100` | `0` / none |
| `commentsMin` / `commentsMax` | integer ≥ 0 | `0` / none |
| `activityDays` | `7` \| `30` \| `90` | none |
| `externalPrs` | `1` | off |
| `engagement` | `all` \| `public-pr` \| `private-advisory` | `all` |
| `health` | `all` \| `active` \| `slow` \| `dormant` | `all` |
| `minComplexity` | `0`–`5` | `0` |
| `license` | `all` \| `none` \| `other` \| SPDX id | `all` |
| `sort` | `match` \| `newest` \| `stars` \| `popularity` \| `activity` | `match` |
| `limit` | `1`–`100` | `50` |
| `cursor` | opaque string | none |

The full semantics of each filter (and the `match` trust ranking) are documented in [Feed and ingestion](../guides/feed.md).

## Cursor pagination

`cursor` is an opaque base64 offset token returned by the API; pass it back as the `cursor` query parameter for the next page. It is `null` on the last page. The SPA uses TanStack Query infinite queries and appends pages on scroll.

## Origins

- **Development** — the Vite dev server hosts both the SPA and the Worker (via `@cloudflare/vite-plugin`), so the SPA and API share an origin at `:5173`.
- **Custom API origin** — `VITE_API_URL` (client env) overrides the API origin; only needed when pointing the client at a separately hosted Worker.
- **Production** — same origin: the Worker serves the SPA from its `[assets]` binding and runs code only under `/api/*`.
- **Sign-in** — the SPA route `/signin` offers GitHub and email/password. Better Auth owns `/api/auth/*`; the GitHub OAuth callback is `<APP_URL>/api/auth/callback/github` and must be registered with the GitHub OAuth App.

## Query-string auth banners

The shell reads `?auth=error|state|unconfigured` and `?signed_in=1` on load to render the session banner, then clears them so a refresh does not re-show the message.
