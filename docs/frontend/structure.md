---
icon: lucide/component
---

# Frontend structure

The SPA lives in `src/client/`. The authoritative file tree is in [Directory structure](../development/directory-structure.md); this page explains how the pieces fit together.

## Layout

- **`src/main.tsx`** — bootstrap: `QueryClientProvider` + `RouterProvider`.
- **`src/App.tsx`** — root component; `createAppRouter()` is exported so tests render a fresh router (`App.test.tsx`).
- **`src/router.tsx`** — TanStack Router tree; route params (`/repos/$owner/$name`, `/u/$login`) and `validateSearch` on `/feed`.
- **`src/api.ts`** — typed fetch wrapper; adds `x-patchyard-request: 1` to mutations and reads `VITE_API_URL` for the origin.
- **`src/lib/auth-client.ts`** — `better-auth/react` client used by `/signin` (email/password + GitHub) and sign-out.
- **`src/lib/`** — `queries.ts` (TanStack Query keys + fetchers), `format.ts` (age/level labels), `shortcuts.ts` (shared shortcut list used by the help dialog and Settings).
- **`src/components/`** — pure UI: `Shell` (top bar, session banner, nav, notifications panel), `FeedTable` (virtualized rows), `FilterRail`, `ItemDrawer` (detail + claim checklist), `NotificationsPanel`, `HelpDialog`, and `skeletons.tsx` (table/list/stats placeholders). `components/ui/` holds the generated shadcn/ui primitives.
- **`src/pages/`** — one component per route (see [Pages](pages.md)); `SignInPage` renders the email/password and GitHub options.

## Styling

Tailwind CSS v4 (theme + utilities, no preflight) is enabled in `src/styles.css` alongside the custom-property tokens, and `@theme inline` maps those tokens to Tailwind names. New UI uses shadcn/ui primitives from `components/ui/` with token-backed utilities; surfaces not yet migrated keep their legacy classes. No CSS-in-JS, no runtime style library. Dark mode follows `prefers-color-scheme`; fonts are self-hosted IBM Plex under `public/fonts/`. See [Design system](design-system.md).

## Tooling

- **Vite** dev server runs the Worker in-process via `@cloudflare/vite-plugin` (one origin, `workerd`, HMR); `vite-plugin-pwa` precaches assets with `registerType: 'autoUpdate'`. Tailwind runs through `@tailwindcss/vite`.
- **`@/` alias** maps to `src/client/src` (tsconfig `paths`, Vite `resolve.alias`, Vitest) so shadcn components resolve consistently.
- **Tests**: Vitest + jsdom + Testing Library (`vitest.config.ts`); see [Testing](../development/testing.md).
- **Query cache**: `App.tsx` wraps the router in `PersistQueryClientProvider` with a `localStorage` persister. Public queries survive reloads (`maxAge` 24 h); private scopes (`me`, presets, watchlists, leads, claims, notifications, settings, maintainer repos) are excluded.
- **Loading states**: pages render shadcn `Skeleton` placeholders (`TableSkeleton`, `ListSkeleton`, `StatsSkeleton`) while TanStack Query is pending, then swap in content. Filter/severity changes run through `useTransition`, dimming the current list while the next query resolves (`aria-busy`, `opacity-60`).

## Build output

`dist/client/` is served in production by the Worker's `[assets]` binding (see [Cloudflare setup](../deployment/cloudflare.md)); locally the same Vite server serves it with HMR and the Worker API.
