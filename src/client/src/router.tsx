import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { Shell } from './components/Shell'
import { AdvisoriesPage } from './pages/AdvisoriesPage'
import { FeedPage } from './pages/FeedPage'
import { LandingPage } from './pages/LandingPage'
import { LeadsPage } from './pages/LeadsPage'
import { ProfilePage } from './pages/ProfilePage'
import { RepoPage } from './pages/RepoPage'
import { SettingsPage } from './pages/SettingsPage'
import { SignInPage } from './pages/SignInPage'
import { WatchlistsPage } from './pages/WatchlistsPage'

const rootRoute = createRootRoute({ component: Shell })

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LandingPage,
})

const feedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/feed',
  validateSearch: (search: Record<string, unknown>) => search,
  component: FeedPage,
})

const advisoriesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/advisories',
  component: AdvisoriesPage,
})

const leadsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/leads',
  component: LeadsPage,
})

const watchlistsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/watchlists',
  component: WatchlistsPage,
})

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signin',
  component: SignInPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsPage,
})

const repoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/repos/$owner/$name',
  component: RepoPage,
})

const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/u/$login',
  component: ProfilePage,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  feedRoute,
  advisoriesRoute,
  leadsRoute,
  watchlistsRoute,
  signInRoute,
  settingsRoute,
  repoRoute,
  profileRoute,
])

export function createAppRouter() {
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
    defaultNotFoundComponent: () => (
      <div className="empty-state">
        <h2>Page not found</h2>
        <p>Use the navigation above or press g then f to return to the feed.</p>
      </div>
    ),
  })
}

export const router = createAppRouter()

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
