import type {
  AdvisoryResponse,
  Claim,
  FeedFilters,
  FeedResponse,
  IngestStatus,
  Lead,
  Notification,
  NotificationSettings,
  Preset,
  PublicProfile,
  RepoResponse,
  SessionUser,
  Watchlist,
} from '@patchyard/shared'
import { feedFiltersToSearchParams } from '@patchyard/shared'

const BASE = import.meta.env.VITE_API_URL ?? ''

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = init.method ?? 'GET'
  const headers = new Headers(init.headers)
  if (init.body) headers.set('content-type', 'application/json')
  if (!['GET', 'HEAD'].includes(method)) headers.set('x-patchyard-request', '1')
  const response = await fetch(`${BASE}/api${path}`, {
    ...init,
    method,
    headers,
    credentials: 'include',
  })
  if (!response.ok) {
    let message = response.statusText
    try {
      const body = (await response.json()) as { error?: string }
      message = body.error ?? message
    } catch {
      // Keep the status text when the body is not JSON.
    }
    throw new ApiError(message, response.status)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const api = {
  config: () => request<{ githubAuth: boolean; emailPassword: boolean }>('/config'),
  me: () => request<{ user: SessionUser | null }>('/me'),
  feed: (filters: FeedFilters, cursor: string | null) => {
    const params = feedFiltersToSearchParams(filters)
    if (cursor) params.set('cursor', cursor)
    return request<FeedResponse>(`/feed?${params}`)
  },
  repo: (owner: string, name: string) =>
    request<RepoResponse>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`),
  advisories: (cursor: string | null, severity?: string) => {
    const params = new URLSearchParams()
    if (cursor) params.set('cursor', cursor)
    if (severity) params.set('severity', severity)
    return request<AdvisoryResponse>(`/advisories?${params}`)
  },
  profile: (login: string) =>
    request<{ user: PublicProfile }>(`/users/${encodeURIComponent(login)}`),
  presets: () => request<{ presets: Preset[] }>('/presets'),
  createPreset: (name: string, filters: Record<string, unknown>) =>
    request<{ preset: Preset }>('/presets', {
      method: 'POST',
      body: JSON.stringify({ name, filters }),
    }),
  deletePreset: (id: string) => request<{ ok: true }>(`/presets/${id}`, { method: 'DELETE' }),
  watchlists: () => request<{ watchlists: Watchlist[] }>('/watchlists'),
  createWatchlist: (name: string, notifyMode: Watchlist['notifyMode']) =>
    request<{ watchlist: Watchlist }>('/watchlists', {
      method: 'POST',
      body: JSON.stringify({ name, notifyMode }),
    }),
  updateWatchlist: (id: string, body: { name?: string; notifyMode?: Watchlist['notifyMode'] }) =>
    request<{ ok: true }>(`/watchlists/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteWatchlist: (id: string) => request<{ ok: true }>(`/watchlists/${id}`, { method: 'DELETE' }),
  addWatchlistItem: (id: string, repoId: string, presetId: string) =>
    request<{ ok: true }>(`/watchlists/${id}/items`, {
      method: 'POST',
      body: JSON.stringify({ repoId, presetId }),
    }),
  removeWatchlistItem: (id: string, itemId: string) =>
    request<{ ok: true }>(`/watchlists/${id}/items/${itemId}`, { method: 'DELETE' }),
  leads: () => request<{ leads: Lead[] }>('/leads'),
  saveLead: (repoId: string, itemId: string, status: Lead['status'] = 'saved') =>
    request<{ ok: true }>('/leads', {
      method: 'POST',
      body: JSON.stringify({ repoId, itemId, status }),
    }),
  updateLead: (id: string, body: { status?: Lead['status']; prUrl?: string | null }) =>
    request<{ ok: true }>(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteLead: (id: string) => request<{ ok: true }>(`/leads/${id}`, { method: 'DELETE' }),
  claims: () => request<{ claims: Claim[] }>('/claims'),
  claim: (repoId: string, itemId: string) =>
    request<{ ok: true; expiresAt: string }>('/claims', {
      method: 'POST',
      body: JSON.stringify({ repoId, itemId }),
    }),
  updateClaim: (id: string, body: { status?: Claim['status']; prUrl?: string | null }) =>
    request<{ ok: true }>(`/claims/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteClaim: (id: string) => request<{ ok: true }>(`/claims/${id}`, { method: 'DELETE' }),
  notifications: () => request<{ notifications: Notification[]; unread: number }>('/notifications'),
  markNotificationsRead: (ids: string[] = [], all = false) =>
    request<{ ok: true }>('/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids, all }),
    }),
  settings: () => request<{ settings: NotificationSettings }>('/settings'),
  updateSettings: (settings: NotificationSettings) =>
    request<{ ok: true }>('/settings', { method: 'PUT', body: JSON.stringify(settings) }),
  pushSubscribe: (subscription: PushSubscriptionJSON) =>
    request<{ ok: true }>('/push/subscribe', {
      method: 'POST',
      body: JSON.stringify(subscription),
    }),
  exportData: () => request<Record<string, unknown>>('/me/export'),
  deleteAccount: () => request<{ ok: true }>('/me', { method: 'DELETE' }),
  logout: () => request<{ ok: true }>('/auth/sign-out', { method: 'POST', body: '{}' }),
  ingestHealth: () => request<IngestStatus>('/health'),
}

export function loginUrl(): string {
  return '/signin'
}
