---
icon: lucide/mouse-pointer-click
---

# Using the app

The SPA is a single top bar (`Shell.tsx`) with four primary destinations, plus settings, notifications and the profile. Press `?` anywhere for the keyboard-shortcut help dialog.

## Pages

| Route | Page | What it is for |
| --- | --- | --- |
| `/` | Landing | Public marketing page; the app entry point |
| `/feed` | Feed | The ranked list of open security work, with filters in the left rail and infinite scroll |
| `/advisories` | Advisories | GitHub Security Advisories, filterable by severity |
| `/leads` | Saved | Private bookmarks for items you want to work on |
| `/watchlists` | Watchlists | Saved repositories and filter presets |
| `/repos/:owner/:name` | Repository | Repository summary, health and its open items |
| `/u/:login` | Profile | Public opt-in profile |
| `/settings` | Settings | Account, notification preferences (in-app, push, email, digest, per-user cap) |

## Core flows

- **Browse the feed.** Filters (languages, kinds, provenance, stars, popularity, comments, activity, health, complexity, license, engagement, sort) live in the URL as query parameters, so a filtered feed is linkable and survives reloads. See [Feed and ingestion](feed.md) for the full filter contract and provenance/trust ranking.
- **Open an item.** Click a row (or use the keyboard) to open the right-hand drawer with the item detail and a Save bookmark action.
- **Save bookmarks.** Saving is private and acts as a bookmark for work you may want to pick up. It does not claim or assign the item, and multiple people can save the same item. Assignment and progress stay in Git.
- **Save work.** Presets and watchlists are owned per user; the `matching` job turns new feed items that match them into notifications.
- **Sign in.** `/signin` offers GitHub OAuth (`read:user`, `user:email`) and a normal email + password account (Better Auth). The GitHub button only appears when the deployment has `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` configured; otherwise the page explains that email/password is available. A dismissible session banner under the top bar confirms sign-in; OAuth errors arrive as `?auth=error|state|unconfigured` banners. Passwords are hashed by Better Auth and never stored in plain text.
- **Notifications.** The bell opens the notifications panel with unread count and mark-all-read; it closes on outside click or route change.
- **Settings.** The gear opens account settings including push subscription (VAPID) and notification preferences.

## Data you can export or delete

Signed-in users can export their data as JSON (`GET /api/me/export`) and delete their account (`DELETE /api/me`), which removes owned records. See [Endpoints](../backend/endpoints.md) for the full API surface.
