---
icon: lucide/file-text
---

# Pages

Route table for the SPA (`src/client/src/router.tsx`). All routes share the `Shell` (top bar, session banner, notifications, shortcuts). Unknown paths render a "Page not found" empty state.

| Path | Component | Purpose |
| --- | --- | --- |
| `/` | `LandingPage` | Public marketing page |
| `/feed` | `FeedPage` | Ranked feed + filter rail; `validateSearch` keeps filter state in the URL |
| `/advisories` | `AdvisoriesPage` | GitHub Security Advisories |
| `/leads` | `LeadsPage` | Saved bookmarks |
| `/watchlists` | `WatchlistsPage` | Saved filter presets and watched repositories |
| `/signin` | `SignInPage` | Centered shadcn card with GitHub and email/password tabs (Better Auth) |
| `/settings` | `SettingsPage` | Sidebar sections (Notifications, Privacy, Shortcuts) with cards on the right |
| `/repos/:owner/:name` | `RepoPage` | Repository detail: health, items, declaration |
| `/u/:login` | `ProfilePage` | Public contributor profile (opt-in) |

## Shell chrome

- **Top bar** — brand, primary nav (Feed, Advisories, Saved, Watchlists), notifications bell with unread count, settings gear, avatar/profile link.
- **Session banner** — dismissible banner under the top bar confirming sign-in (or reporting `?auth=error|state|unconfigured`); dismissed state stored per identity (`guest` or `user:<login>`) in `localStorage`.
- **Help dialog** — `?` opens the keyboard-shortcut list; the same list is shown in Settings.

## Navigation

- TanStack Router with type-safe links; `defaultPreload: 'intent'` preloads on hover intent.
- Feed filters live in the query string, so `/feed?languages=Rust&health=active` is a shareable, reload-safe URL. See [URLs](urls.md).
