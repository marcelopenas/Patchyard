---
icon: lucide/route
---

# Endpoints

The complete API surface of the Worker (`src/worker/src/api.ts`, mounted at `/api`). Unless marked public, endpoints require a session cookie issued by Better Auth; every **mutating** application endpoint (`POST`/`PUT`/`PATCH`/`DELETE`) also requires the `x-patchyard-request: 1` header. Better Auth's own `/api/auth/*` routes are exempt from that header and use Better Auth's origin checks instead.

Anonymous data reads are **cache-only**: the Worker serves them from KV and never runs a fresh D1 query. If no cached payload exists for the requested filters/path, it returns `401` and the SPA asks the visitor to sign in. Signed-in requests may query D1 (subject to rate limits), and public payloads are written back to the cache. The cache is refreshed hourly by a scheduled job (feed, advisories and health) with 1–2 hour TTLs. Responses carry `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` and `X-Cache` headers; per-identity limits are **120 requests/minute** anonymously and **600 requests/minute** signed in.

## Feed & content (public reads)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/feed` | Ranked feed; filters and cursor — see [Feed and ingestion](../guides/feed.md) |
| GET | `/api/advisories` | Advisory feed (`severity` filter, same cursor) |
| GET | `/api/repos/:owner/:name` | Repository summary, health and open items |
| GET | `/api/users/:login` | Public profile (users who opted in) |
| GET | `/api/health` | Ingestion counters: repos, items, open items, last run |
| GET | `/api/config` | Public capabilities: `{ githubAuth, emailPassword }` used by the sign-in page |

## Auth & session

Auth is provided by [Better Auth](https://better-auth.com). It owns `/api/auth/*` (capabilities are mounted by `createAuth()` in `src/worker/src/lib/better-auth.ts`); the SPA uses `better-auth/react`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/sign-up/email` | Create an email/password account (body: `name`, `email`, `password`) |
| POST | `/api/auth/sign-in/email` | Sign in with email/password |
| POST | `/api/auth/sign-in/social` | Start GitHub OAuth (body: `provider: "github"`, `callbackURL`) |
| GET | `/api/auth/callback/github` | GitHub OAuth callback; sets the session cookie |
| GET | `/api/auth/get-session` | Current Better Auth session |
| POST | `/api/auth/sign-out` | Clear the session |
| GET | `/api/me` | Current application user (`{ user: null }` when signed out) |

The `name` field on sign-up is Patchyard's public `login`; the `users` table keeps its existing columns, with Better Auth's `user`, `session`, `account` and `verification` models mapped onto `users`, `sessions`, `accounts` and `verifications` (migration `003_auth.sql`).

## Presets & watchlists

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/presets` | List saved filter presets |
| POST | `/api/presets` | Create a preset |
| PUT | `/api/presets/:id` | Update a preset |
| DELETE | `/api/presets/:id` | Delete a preset |
| GET | `/api/watchlists` | List watchlists |
| POST | `/api/watchlists` | Create a watchlist |
| PUT | `/api/watchlists/:id` | Update a watchlist |
| DELETE | `/api/watchlists/:id` | Delete a watchlist |
| POST | `/api/watchlists/:id/items` | Add an item to a watchlist |
| DELETE | `/api/watchlists/:id/items/:itemId` | Remove an item from a watchlist |

## Leads & claims

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/leads` | List saved leads |
| POST | `/api/leads` | Create a lead |
| PATCH | `/api/leads/:id` | Update a lead |
| DELETE | `/api/leads/:id` | Delete a lead |
| GET | `/api/claims` | List my claims |
| POST | `/api/claims` | Claim an item (up to five active claims; a claim checklist opens in the SPA) |
| PATCH | `/api/claims/:id` | Update claim status / PR URL |
| DELETE | `/api/claims/:id` | Cancel a claim |

## Notifications & settings

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/notifications` | Notifications and unread count |
| POST | `/api/notifications/read` | Mark notifications read (all or per-id) |
| GET | `/api/settings` | Notification preferences (in-app, push, email, digest, per-user cap) |
| PUT | `/api/settings` | Update notification preferences |
| POST | `/api/push/subscribe` | Register a Web Push subscription (needs `VITE_VAPID_PUBLIC_KEY`) |
| DELETE | `/api/push/subscribe` | Remove the Web Push subscription |

## Data rights

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/me/export` | JSON export of everything the user owns |
| DELETE | `/api/me` | Delete the account and owned records |

## Error conventions

- `400` for invalid feed filters (`{"error":"Invalid feed filters"}`) — fail loud, never silently ignore stale links.
- `401` without a session. GitHub sign-in is disabled when `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` are unset; email/password still works.
- `429` when the per-identity rate limit is exhausted; retry after the `Retry-After` value.
- Schema violations on bodies are rejected by Valibot (`@patchyard/shared`) before reaching handlers.
