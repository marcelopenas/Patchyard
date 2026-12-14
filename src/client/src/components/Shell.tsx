import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { Bell, BookOpen, Bug, Github, ListChecks, Settings, ShieldCheck, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, loginUrl } from '../api'
import { useMe, useNotifications } from '../lib/queries'
import { HelpDialog } from './HelpDialog'
import { NotificationsPanel } from './NotificationsPanel'

const NAV = [
  { to: '/feed', label: 'Feed', icon: Bug },
  { to: '/advisories', label: 'Advisories', icon: ShieldCheck },
  { to: '/leads', label: 'Saved', icon: ListChecks },
  { to: '/watchlists', label: 'Watchlists', icon: BookOpen },
] as const

export function Shell() {
  const me = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [helpOpen, setHelpOpen] = useState(false)
  const [notificationsPath, setNotificationsPath] = useState<string | null>(null)
  const [banner, setBanner] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('auth') === 'error') return 'GitHub sign-in failed. Please try again.'
    if (params.get('auth') === 'state') return 'The sign-in request expired. Please try again.'
    if (params.get('auth') === 'unconfigured')
      return 'GitHub sign-in is not configured on this deployment.'
    if (params.get('signed_in') === '1') return 'Signed in.'
    return null
  })
  const gPressed = useRef(false)
  const gTimer = useRef<number | null>(null)
  const notificationsButtonRef = useRef<HTMLButtonElement>(null)
  const notificationsPanelRef = useRef<HTMLDivElement>(null)
  const [dismissedSession, setDismissedSession] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('patchyard:session-banner')
    } catch {
      return null
    }
  })
  const user = me.data?.user ?? null
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const isLanding = pathname === '/'
  const notificationsOpen = notificationsPath === pathname
  const lastPathname = useRef(pathname)
  const sessionIdentity = user ? `user:${user.login}` : 'guest'
  const showSessionBanner = dismissedSession !== sessionIdentity
  const notifications = useNotifications(Boolean(user))
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => queryClient.invalidateQueries(),
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable
      if (typing) return

      if (event.key === '?') {
        event.preventDefault()
        setHelpOpen((open) => !open)
        return
      }
      if (event.key === '/') {
        event.preventDefault()
        const search = document.querySelector<HTMLInputElement>('#feed-search')
        if (search) search.focus()
        else navigate({ to: '/feed' })
        return
      }
      if (event.key === 'g') {
        gPressed.current = true
        if (gTimer.current) window.clearTimeout(gTimer.current)
        gTimer.current = window.setTimeout(() => {
          gPressed.current = false
        }, 800)
        return
      }
      if (gPressed.current) {
        const destination = {
          f: '/feed',
          a: '/advisories',
          l: '/leads',
          w: '/watchlists',
          s: '/settings',
        }[event.key]
        if (destination) {
          event.preventDefault()
          navigate({ to: destination })
        }
        gPressed.current = false
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate])

  useEffect(() => {
    if (lastPathname.current === pathname) return
    lastPathname.current = pathname
    setHelpOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!notificationsOpen) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (notificationsPanelRef.current?.contains(target)) return
      if (notificationsButtonRef.current?.contains(target)) return
      setNotificationsPath(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [notificationsOpen])

  function dismissSessionBanner() {
    setDismissedSession(sessionIdentity)
    try {
      window.localStorage.setItem('patchyard:session-banner', sessionIdentity)
    } catch {
      // Storage can be unavailable in private browsing; dismissal still applies for this session.
    }
  }

  return (
    <div className={isLanding ? 'app app-landing' : 'app'}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand" aria-label="Patchyard home">
            <img src="/icon.svg" alt="" width={24} height={24} />
            <span>Patchyard</span>
          </Link>
          <nav className="nav" aria-label="Primary">
            {NAV.map((entry) => {
              const Icon = entry.icon
              return (
                <Link
                  key={entry.to}
                  to={entry.to}
                  className="nav-link"
                  aria-label={entry.label}
                  activeProps={{ className: 'nav-link active' }}
                >
                  <Icon size={15} aria-hidden />
                  <span>{entry.label}</span>
                </Link>
              )
            })}
          </nav>
          <div className="topbar-actions">
            <a
              className="icon-button"
              href="https://github.com/marcelopenas/Patchyard"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub repository"
            >
              <Github size={16} aria-hidden />
            </a>
            <button
              ref={notificationsButtonRef}
              type="button"
              className="icon-button"
              aria-label={`Notifications${notifications.data?.unread ? ` (${notifications.data.unread} unread)` : ''}`}
              aria-expanded={notificationsOpen}
              onClick={() =>
                setNotificationsPath((openPath) => (openPath === pathname ? null : pathname))
              }
            >
              <Bell size={16} aria-hidden />
              {notifications.data?.unread ? (
                <span className="unread-dot" aria-hidden>
                  {notifications.data.unread}
                </span>
              ) : null}
            </button>
            <Link to="/settings" className="icon-button" aria-label="Settings">
              <Settings size={16} aria-hidden />
            </Link>
            {me.isPending ? (
              <div className="user-menu" aria-hidden="true">
                <span className="user-link">
                  <Skeleton className="size-[22px] rounded-full" />
                  <Skeleton className="h-3 w-20" />
                </span>
                <Skeleton className="h-3 w-10" />
              </div>
            ) : user ? (
              <div className="user-menu animate-in fade-in duration-150">
                <Link to="/u/$login" params={{ login: user.login }} className="user-link">
                  {user.avatarUrl ? (
                    <img src={user.avatarUrl} alt="" width={22} height={22} className="avatar" />
                  ) : (
                    <User size={16} aria-hidden />
                  )}
                  <span>{user.login}</span>
                </Link>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => logout.mutate()}
                  disabled={logout.isPending}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <Button asChild className="animate-in fade-in duration-150">
                <a href={loginUrl()}>Sign in</a>
              </Button>
            )}
          </div>
        </div>
      </header>

      {banner ? (
        <div className="banner" role="status">
          <span>{banner}</span>
          <button type="button" className="text-button" onClick={() => setBanner(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      {!banner && showSessionBanner && user ? (
        <div className="banner session-banner" role="status">
          <span>{`Signed in as ${user.login}.`}</span>
          <div className="banner-actions">
            <button type="button" className="text-button" onClick={dismissSessionBanner}>
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {notificationsOpen ? (
        <NotificationsPanel
          data={notifications.data}
          panelRef={notificationsPanelRef}
          onClose={() => setNotificationsPath(null)}
          onMarkAll={() => {
            api.markNotificationsRead([], true).then(() => notifications.refetch())
          }}
        />
      ) : null}

      <div className={isLanding ? 'app-body landing-body' : 'app-body'}>
        <main id="main" className="main">
          <Outlet />
        </main>
      </div>
      {helpOpen ? <HelpDialog onClose={() => setHelpOpen(false)} /> : null}
    </div>
  )
}
