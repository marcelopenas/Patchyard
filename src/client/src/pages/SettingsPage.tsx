import type { NotificationSettings } from '@patchyard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell, Keyboard, Loader2, Shield } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { api, loginUrl } from '../api'
import { useMe, useSettings } from '../lib/queries'
import { SHORTCUTS } from '../lib/shortcuts'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? ''

const SECTIONS = [
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'privacy', label: 'Privacy and account', icon: Shield },
  { id: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard },
] as const

function urlBase64ToUint8Array(value: string): ArrayBuffer {
  const padding = '='.repeat((4 - (value.length % 4)) % 4)
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  return Uint8Array.from(raw, (character) => character.charCodeAt(0)).buffer
}

const DEFAULTS: NotificationSettings = {
  inApp: true,
  push: true,
  email: false,
  dailyDigest: true,
  perUserCap: 10,
}

export function SettingsPage() {
  const me = useMe()
  const user = me.data?.user ?? null
  const settingsQuery = useSettings(Boolean(user))
  const queryClient = useQueryClient()
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULTS)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState<(typeof SECTIONS)[number]['id']>('notifications')

  useEffect(() => {
    if (settingsQuery.data) setSettings(settingsQuery.data.settings)
  }, [settingsQuery.data])

  const save = useMutation({
    mutationFn: () => api.updateSettings(settings),
    onSuccess: () => {
      setStatus('Notification settings saved.')
      queryClient.invalidateQueries({ queryKey: ['settings'] })
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  const deleteAccount = useMutation({
    mutationFn: api.deleteAccount,
    onSuccess: () => {
      setStatus('Account deleted.')
      queryClient.invalidateQueries()
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })

  async function enablePush() {
    if (!VAPID_PUBLIC_KEY) {
      setError('Web Push is not configured: set VITE_VAPID_PUBLIC_KEY for the client.')
      return
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setError('This browser does not support Web Push.')
      return
    }
    try {
      const registration = await navigator.serviceWorker.ready
      const existing = await registration.pushManager.getSubscription()
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        }))
      await api.pushSubscribe(subscription.toJSON())
      setStatus('Web Push subscription saved.')
    } catch (pushError) {
      setError(pushError instanceof Error ? pushError.message : 'Could not enable Web Push.')
    }
  }

  async function exportData() {
    try {
      const data = await api.exportData()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'patchyard-export.json'
      link.click()
      URL.revokeObjectURL(url)
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Export failed.')
    }
  }

  return (
    <div className="page settings-page">
      <header className="page-header">
        <div>
          <h1>Settings</h1>
          <p className="page-subtitle">
            {user
              ? `Signed in as ${user.login}. Your email stays private and is never shown on your public profile.`
              : 'Browsing without an account. Sign in to manage notification channels, export your data, or delete your account.'}
          </p>
        </div>
      </header>

      {user && settingsQuery.isLoading ? (
        <div className="grid items-start gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          <div className="flex flex-col gap-2" aria-hidden="true">
            {SECTIONS.map((section) => (
              <Skeleton key={section.id} className="h-8 w-full" />
            ))}
          </div>
          <div className="flex flex-col gap-6" aria-hidden="true">
            {SECTIONS.map((section) => (
              <Card key={section.id}>
                <CardHeader>
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-3 w-64" />
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-1/2" />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="self-start lg:sticky lg:top-24">
            <nav
              aria-label="Settings sections"
              className="flex flex-row gap-1 overflow-x-auto lg:flex-col"
            >
              {SECTIONS.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  onClick={() => setActive(section.id)}
                  aria-current={active === section.id ? 'location' : undefined}
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap transition-colors ${
                    active === section.id
                      ? 'bg-secondary font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                  }`}
                >
                  <section.icon size={15} aria-hidden />
                  {section.label}
                </a>
              ))}
            </nav>
          </aside>

          <div className="flex min-w-0 flex-col gap-6">
            {user ? (
              <>
                <Card id="notifications" className="scroll-mt-24">
                  <CardHeader>
                    <CardTitle>Notifications</CardTitle>
                    <CardDescription>
                      Choose how Patchyard tells you about new work that matches your watchlists.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <div className="toggle-grid">
                      {(
                        [
                          [
                            'inApp',
                            'In-app',
                            'Always recorded and shown in the notification panel.',
                          ],
                          [
                            'push',
                            'Web Push',
                            'PWA notifications. iOS requires Add to Home Screen.',
                          ],
                          [
                            'email',
                            'Email',
                            'Preference only for now — email delivery is not wired up yet.',
                          ],
                          ['dailyDigest', 'Daily digest', 'Batch watchlist matches once per day.'],
                        ] as const
                      ).map(([key, label, description]) => (
                        <Label key={key} className="toggle-row" htmlFor={`setting-${key}`}>
                          <Checkbox
                            id={`setting-${key}`}
                            checked={settings[key]}
                            onCheckedChange={(checked) =>
                              setSettings((current) => ({ ...current, [key]: checked === true }))
                            }
                          />
                          <span>
                            <strong>{label}</strong>
                            <small>{description}</small>
                          </span>
                        </Label>
                      ))}
                    </div>

                    <Label className="field inline-field" htmlFor="daily-cap">
                      <span>Daily cap per user</span>
                      <Input
                        id="daily-cap"
                        type="number"
                        min={1}
                        max={100}
                        value={settings.perUserCap}
                        onChange={(event) =>
                          setSettings((current) => ({
                            ...current,
                            perUserCap: Math.max(1, Math.min(100, Number(event.target.value) || 1)),
                          }))
                        }
                      />
                    </Label>

                    <div className="action-row">
                      <Button onClick={() => save.mutate()} disabled={save.isPending}>
                        {save.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
                        {save.isPending ? 'Saving…' : 'Save settings'}
                      </Button>
                      <Button variant="outline" onClick={enablePush}>
                        Enable Web Push
                      </Button>
                    </div>
                    <p className="muted">
                      Web Push subscriptions are stored now; delivery ships with the notification
                      worker. It needs VAPID keys on the Worker and client, and iOS requires
                      installing the PWA first.
                    </p>
                  </CardContent>
                </Card>

                <Card id="privacy" className="scroll-mt-24">
                  <CardHeader>
                    <CardTitle>Privacy and account</CardTitle>
                    <CardDescription>
                      Export your data or remove your account and every private record attached to
                      it.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <p className="muted">
                      GitHub tokens stay server-side and are encrypted with{' '}
                      <code>SESSION_SECRET</code>. Account deletion removes sessions, presets,
                      watchlists, leads, claims, notifications and push subscriptions.
                    </p>
                    <div className="action-row">
                      <Button variant="outline" onClick={exportData}>
                        Export my data
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => {
                          if (
                            window.confirm(
                              'Delete your account and all private data? This cannot be undone.'
                            )
                          ) {
                            deleteAccount.mutate()
                          }
                        }}
                        disabled={deleteAccount.isPending}
                      >
                        {deleteAccount.isPending ? (
                          <Loader2 className="animate-spin" aria-hidden />
                        ) : null}
                        {deleteAccount.isPending ? 'Deleting…' : 'Delete account'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </>
            ) : (
              <Card id="notifications" className="scroll-mt-24">
                <CardHeader>
                  <CardTitle>Notifications</CardTitle>
                  <CardDescription>
                    Sign in to choose in-app, Web Push and email notifications, set a daily digest,
                    and manage watchlists.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button asChild>
                    <a href={loginUrl()}>Sign in</a>
                  </Button>
                </CardContent>
              </Card>
            )}

            <Card id="shortcuts" className="scroll-mt-24">
              <CardHeader>
                <CardTitle>Keyboard shortcuts</CardTitle>
                <CardDescription>
                  Move through Patchyard without touching the mouse.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="shortcut-grid">
                  {SHORTCUTS.map(([keys, description]) => (
                    <div key={keys}>
                      <dt>
                        {keys.split(' / ').map((key) => (
                          <kbd key={key}>{key}</kbd>
                        ))}
                      </dt>
                      <dd>{description}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>

            {user && status ? <p className="form-success">{status}</p> : null}
            {user && error ? <p className="form-error">{error}</p> : null}
          </div>
        </div>
      )}
    </div>
  )
}
