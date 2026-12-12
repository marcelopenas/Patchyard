import type { Claim, Lead, Notification, Preset, PublicProfile, Watchlist } from '@patchyard/shared'
import {
  decodeFeedCursor,
  encodeFeedCursor,
  feedFiltersFromRecord,
  feedFiltersToSearchParams,
  parseFeedFilters,
} from '@patchyard/shared'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { AppEnv } from './app-env'
import {
  ClaimInputSchema,
  ClaimUpdateSchema,
  LeadInputSchema,
  LeadUpdateSchema,
  NotificationReadSchema,
  PresetInputSchema,
  PushSubscriptionSchema,
  readJson,
  requireDb,
  requireUser,
  SettingsSchema,
  WatchlistInputSchema,
  WatchlistItemInputSchema,
  WatchlistUpdateSchema,
} from './lib/api-helpers'
import { loadUser } from './lib/auth'
import { createAuth } from './lib/better-auth'
import { CACHE_TTL, readCached, setCacheHeaders, writeCached } from './lib/cache'
import { checkRateLimit } from './lib/rate-limit'
import { FEED_COLUMNS } from './lib/feed-query'
import { loadAdvisories, loadFeed, loadHealth, loadRepo, repoJson } from './lib/public-reads'
import { type FeedRow, rowToFeedItem, rowToHealth } from './lib/rows'

export const api = new Hono<AppEnv>()

const ALLOWED_ORIGINS = new Set([
  'https://patchyard.marcelopenas.workers.dev',
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:8787',
])

api.use('*', async (c, next) => {
  c.set('user', null)
  c.set('sessionId', null)
  if (!c.env?.DB) {
    await next()
    return
  }
  try {
    const auth = createAuth(c.env)
    const session = await auth.api.getSession({ headers: c.req.raw.headers })
    if (session) {
      const user = await loadUser(c.env.DB, session.user.id)
      if (user) {
        c.set('user', user)
        c.set('sessionId', session.session.id)
      }
    }
  } catch (error) {
    console.error('Session lookup failed', error)
  }
  await next()
})

api.use('*', async (c, next) => {
  if (c.req.method === 'OPTIONS') {
    await next()
    return
  }
  const user = c.get('user')
  const identity = user ? `user:${user.id}` : `ip:${c.req.header('cf-connecting-ip') ?? 'unknown'}`
  const result = await checkRateLimit(c.env.KV, identity, user ? 600 : 120, 60)
  c.header('RateLimit-Limit', String(result.limit))
  c.header('RateLimit-Remaining', String(result.remaining))
  c.header('RateLimit-Reset', String(result.resetSeconds))
  if (!result.allowed) {
    c.header('Retry-After', String(result.resetSeconds))
    return c.json({ error: 'Rate limit exceeded. Try again shortly.' }, 429)
  }
  await next()
})

api.use('*', async (c, next) => {
  if (
    ['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) ||
    c.req.path.startsWith('/api/auth/') ||
    c.req.path.startsWith('/auth/')
  ) {
    await next()
    return
  }
  const marker = c.req.header('x-patchyard-request')
  if (marker !== '1') {
    throw new HTTPException(403, { message: 'Missing mutation header' })
  }
  const origin = c.req.header('origin')
  if (origin) {
    const requestOrigin = new URL(c.req.url).origin
    if (!ALLOWED_ORIGINS.has(origin) && origin !== requestOrigin) {
      throw new HTTPException(403, { message: 'Origin is not allowed' })
    }
  }
  await next()
})

/**
 * Canonical cache key: default filters and an empty query string collapse to
 * `feed:`, so anonymous readers hit the payload warmed by the cron job.
 */
function feedCacheKey(filters: ReturnType<typeof parseFeedFilters>, offset: number): string {
  const params = feedFiltersToSearchParams(filters)
  if (offset > 0) params.set('cursor', encodeFeedCursor(offset))
  return `feed:${params.toString()}`
}

api.get('/feed', async (c) => {
  const db = requireDb(c)
  let filters: ReturnType<typeof parseFeedFilters>
  try {
    filters = parseFeedFilters(new URL(c.req.url).searchParams)
  } catch {
    throw new HTTPException(400, { message: 'Invalid feed filters' })
  }
  const offset = decodeFeedCursor(c.req.query('cursor'))
  const user = c.get('user')
  const cacheKey = feedCacheKey(filters, offset)

  if (!user) {
    const cached = await readCached<Awaited<ReturnType<typeof loadFeed>>>(c, cacheKey)
    if (cached) {
      setCacheHeaders(c, CACHE_TTL.feed, true)
      return c.json(cached)
    }
    c.header('Cache-Control', 'no-store')
    return c.json(
      { error: 'Sign in to query live data. No cached result exists for these filters.' },
      401
    )
  }

  const payload = await loadFeed(db, filters, user.topLanguages ?? [], offset)
  if (filters.sort !== 'match') {
    setCacheHeaders(c, CACHE_TTL.feed, false)
    await writeCached(c, cacheKey, CACHE_TTL.feed, payload)
  } else {
    c.header('Cache-Control', 'private, no-store')
  }
  return c.json(payload)
})

api.get('/repos/:owner/:name', async (c) => {
  const db = requireDb(c)
  const owner = c.req.param('owner')
  const name = c.req.param('name')
  const cacheKey = `repo:${owner.toLowerCase()}/${name.toLowerCase()}`
  const cached = await readCached<Awaited<ReturnType<typeof loadRepo>>>(c, cacheKey)
  const user = c.get('user')

  if (!user) {
    if (cached) {
      setCacheHeaders(c, CACHE_TTL.repo, true)
      return c.json(cached)
    }
    c.header('Cache-Control', 'no-store')
    return c.json({ error: 'Sign in to query live data for this repository.' }, 401)
  }

  if (cached) {
    setCacheHeaders(c, CACHE_TTL.repo, true)
    return c.json(cached)
  }

  const payload = await loadRepo(db, owner, name)
  if (!payload) throw new HTTPException(404, { message: 'Repository not found' })
  setCacheHeaders(c, CACHE_TTL.repo, false)
  await writeCached(c, cacheKey, CACHE_TTL.repo, payload)
  return c.json(payload)
})

api.get('/advisories', async (c) => {
  const db = requireDb(c)
  const severity = c.req.query('severity')
  const limit = Math.min(Math.max(Number(c.req.query('limit') ?? 50), 1), 100)
  const offset = decodeFeedCursor(c.req.query('cursor'))
  const cacheKey = `advisories:${severity ?? 'all'}:${limit}:${offset}`
  const cached = await readCached<Awaited<ReturnType<typeof loadAdvisories>>>(c, cacheKey)
  const user = c.get('user')

  if (!user) {
    if (cached) {
      setCacheHeaders(c, CACHE_TTL.advisories, true)
      return c.json(cached)
    }
    c.header('Cache-Control', 'no-store')
    return c.json({ error: 'Sign in to query live data for advisories.' }, 401)
  }

  if (cached) {
    setCacheHeaders(c, CACHE_TTL.advisories, true)
    return c.json(cached)
  }

  const payload = await loadAdvisories(db, severity, limit, offset)
  setCacheHeaders(c, CACHE_TTL.advisories, false)
  await writeCached(c, cacheKey, CACHE_TTL.advisories, payload)
  return c.json(payload)
})

api.get('/config', (c) => {
  c.header('Cache-Control', 'public, max-age=300')
  return c.json({
    githubAuth: Boolean(c.env.GITHUB_CLIENT_ID && c.env.GITHUB_CLIENT_SECRET),
    emailPassword: true,
  })
})

api.get('/me', (c) => c.json({ user: c.get('user') }))

api.get('/users/:login', async (c) => {
  const db = requireDb(c)
  const login = c.req.param('login')
  const cacheKey = `profile:${login.toLowerCase()}`
  const viewer = c.get('user')

  if (!viewer) {
    const cached = await readCached<{ user: PublicProfile }>(c, cacheKey)
    if (cached) {
      setCacheHeaders(c, CACHE_TTL.repo, true)
      return c.json(cached)
    }
    c.header('Cache-Control', 'no-store')
    return c.json({ error: 'Sign in to query profiles. No cached profile is available.' }, 401)
  }

  const user = await db
    .prepare('SELECT * FROM users WHERE login = ? COLLATE NOCASE')
    .bind(login)
    .first<{
      id: string
      login: string
      email: string
      avatar_url: string | null
      tier: number
      verified_contributions: number
      merged_prs: number
      top_languages: string | null
      profile_public: number
      created_at: string
    }>()
  if (!user) throw new HTTPException(404, { message: 'Profile not found' })
  const isSelf = viewer.id === user.id
  if (!user.profile_public && !isSelf) {
    throw new HTTPException(404, { message: 'Profile not found' })
  }

  const repos = await db
    .prepare(
      `SELECT r.id, r.owner, r.name, r.html_url, COUNT(c.id) AS verified
       FROM claims c JOIN repos r ON r.id = c.repo_id
       WHERE c.user_id = ? AND c.status = 'merged'
       GROUP BY r.id ORDER BY verified DESC LIMIT 10`
    )
    .bind(user.id)
    .all<{ owner: string; name: string; html_url: string | null; verified: number }>()

  const profile: PublicProfile = {
    id: user.id,
    login: user.login,
    email: isSelf ? user.email : '',
    avatarUrl: user.avatar_url,
    tier: user.tier,
    verifiedContributions: user.verified_contributions,
    mergedPrs: user.merged_prs,
    topLanguages: user.top_languages ? (JSON.parse(user.top_languages) as string[]) : [],
    createdAt: user.created_at,
    securityRepos: repos.results.map((repo) => ({
      fullName: `${repo.owner}/${repo.name}`,
      htmlUrl: repo.html_url ?? `https://github.com/${repo.owner}/${repo.name}`,
      verifiedContributions: repo.verified,
    })),
  }
  const payload = { user: profile }
  if (!isSelf) {
    setCacheHeaders(c, CACHE_TTL.repo, false)
    await writeCached(c, cacheKey, CACHE_TTL.repo, payload)
  } else {
    c.header('Cache-Control', 'private, no-store')
  }
  return c.json(payload)
})

api.on(['GET', 'POST'], '/auth/*', (c) => createAuth(c.env).handler(c.req.raw))

api.get('/me/export', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const [presets, watchlists, leads, claims, notifications] = await Promise.all([
    db.prepare('SELECT * FROM presets WHERE user_id = ?').bind(user.id).all(),
    db.prepare('SELECT * FROM watchlists WHERE user_id = ?').bind(user.id).all(),
    db.prepare('SELECT * FROM leads WHERE user_id = ?').bind(user.id).all(),
    db.prepare('SELECT * FROM claims WHERE user_id = ?').bind(user.id).all(),
    db.prepare('SELECT * FROM notifications WHERE user_id = ?').bind(user.id).all(),
  ])
  return c.json({
    user,
    presets: presets.results,
    watchlists: watchlists.results,
    leads: leads.results,
    claims: claims.results,
    notifications: notifications.results,
  })
})

api.delete('/me', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  await db.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run()
  return c.json({ ok: true })
})

api.get('/presets', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const rows = await db
    .prepare('SELECT * FROM presets WHERE user_id = ? ORDER BY updated_at DESC')
    .bind(user.id)
    .all<PresetRow>()
  return c.json({ presets: rows.results.map(mapPreset) })
})

api.post('/presets', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, PresetInputSchema)
  const filters = feedFiltersFromRecord(input.filters)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db
    .prepare(
      'INSERT INTO presets (id, user_id, name, filters, version, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)'
    )
    .bind(id, user.id, input.name, JSON.stringify(filters), now, now)
    .run()
  const row = await db.prepare('SELECT * FROM presets WHERE id = ?').bind(id).first<PresetRow>()
  if (!row) throw new HTTPException(500, { message: 'Failed to create preset' })
  return c.json({ preset: mapPreset(row) }, 201)
})

api.put('/presets/:id', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, PresetInputSchema)
  const row = await db
    .prepare('SELECT * FROM presets WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .first<PresetRow>()
  if (!row) throw new HTTPException(404, { message: 'Preset not found' })
  const filters = feedFiltersFromRecord(input.filters)
  await db
    .prepare('UPDATE presets SET name = ?, filters = ?, updated_at = ? WHERE id = ?')
    .bind(input.name, JSON.stringify(filters), new Date().toISOString(), row.id)
    .run()
  return c.json({ ok: true })
})

api.delete('/presets/:id', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  await db
    .prepare('DELETE FROM presets WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .run()
  return c.json({ ok: true })
})

api.get('/watchlists', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const rows = await db
    .prepare('SELECT * FROM watchlists WHERE user_id = ? ORDER BY updated_at DESC')
    .bind(user.id)
    .all<WatchlistRow>()
  const watchlists: Watchlist[] = []
  for (const row of rows.results) {
    watchlists.push(await loadWatchlist(db, row))
  }
  return c.json({ watchlists })
})

api.post('/watchlists', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, WatchlistInputSchema)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const statements = [
    db
      .prepare(
        'INSERT INTO watchlists (id, user_id, name, notify_mode, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(id, user.id, input.name, input.notifyMode ?? 'daily', now, now),
  ]
  for (const item of input.items ?? []) {
    statements.push(
      db
        .prepare(
          'INSERT INTO watchlist_items (id, watchlist_id, repo_id, preset_id) VALUES (?, ?, ?, ?)'
        )
        .bind(crypto.randomUUID(), id, item.repoId, item.presetId)
    )
  }
  await db.batch(statements)
  return c.json(
    {
      watchlist: await loadWatchlist(db, {
        id,
        user_id: user.id,
        name: input.name,
        notify_mode: input.notifyMode ?? 'daily',
        created_at: now,
        updated_at: now,
      }),
    },
    201
  )
})

api.put('/watchlists/:id', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, WatchlistUpdateSchema)
  const row = await db
    .prepare('SELECT * FROM watchlists WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .first<WatchlistRow>()
  if (!row) throw new HTTPException(404, { message: 'Watchlist not found' })
  await db
    .prepare('UPDATE watchlists SET name = ?, notify_mode = ?, updated_at = ? WHERE id = ?')
    .bind(
      input.name ?? row.name,
      input.notifyMode ?? row.notify_mode,
      new Date().toISOString(),
      row.id
    )
    .run()
  return c.json({ ok: true })
})

api.delete('/watchlists/:id', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  await db
    .prepare('DELETE FROM watchlists WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .run()
  return c.json({ ok: true })
})

api.post('/watchlists/:id/items', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, WatchlistItemInputSchema)
  const watchlist = await db
    .prepare('SELECT id FROM watchlists WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .first<{ id: string }>()
  if (!watchlist) throw new HTTPException(404, { message: 'Watchlist not found' })
  await db
    .prepare(
      `INSERT INTO watchlist_items (id, watchlist_id, repo_id, preset_id) VALUES (?, ?, ?, ?)
       ON CONFLICT(watchlist_id, repo_id, preset_id) DO NOTHING`
    )
    .bind(crypto.randomUUID(), watchlist.id, input.repoId, input.presetId)
    .run()
  return c.json({ ok: true }, 201)
})

api.delete('/watchlists/:id/items/:itemId', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const watchlist = await db
    .prepare('SELECT id FROM watchlists WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .first<{ id: string }>()
  if (!watchlist) throw new HTTPException(404, { message: 'Watchlist not found' })
  await db
    .prepare('DELETE FROM watchlist_items WHERE id = ? AND watchlist_id = ?')
    .bind(c.req.param('itemId'), watchlist.id)
    .run()
  return c.json({ ok: true })
})

api.get('/leads', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const rows = await db
    .prepare(
      `SELECT l.id AS lead_id, l.status AS lead_status, l.pr_url AS lead_pr_url,
              l.created_at AS lead_created_at, l.updated_at AS lead_updated_at,
              ${FEED_COLUMNS}
       FROM leads l
       JOIN items i ON i.id = l.security_item_id
       JOIN repos r ON r.id = i.repo_id
       WHERE l.user_id = ? ORDER BY l.updated_at DESC LIMIT 100`
    )
    .bind(user.id)
    .all<LeadRow>()
  return c.json({ leads: rows.results.map(mapLead) })
})

api.post('/leads', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, LeadInputSchema)
  const item = await db
    .prepare('SELECT id, repo_id FROM items WHERE id = ? AND repo_id = ?')
    .bind(input.itemId, input.repoId)
    .first<{ id: string; repo_id: string }>()
  if (!item) throw new HTTPException(404, { message: 'Item not found' })
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO leads (id, user_id, repo_id, security_item_id, status, pr_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, security_item_id) DO UPDATE SET
         status = excluded.status, pr_url = COALESCE(excluded.pr_url, leads.pr_url),
         updated_at = excluded.updated_at`
    )
    .bind(id, user.id, input.repoId, input.itemId, input.status, input.prUrl, now, now)
    .run()
  return c.json({ ok: true }, 201)
})

api.patch('/leads/:id', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, LeadUpdateSchema)
  const row = await db
    .prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .first<{ id: string; status: string; pr_url: string | null }>()
  if (!row) throw new HTTPException(404, { message: 'Lead not found' })
  await db
    .prepare('UPDATE leads SET status = ?, pr_url = ?, updated_at = ? WHERE id = ?')
    .bind(
      input.status ?? row.status,
      input.prUrl === undefined ? row.pr_url : input.prUrl,
      new Date().toISOString(),
      row.id
    )
    .run()
  return c.json({ ok: true })
})

api.delete('/leads/:id', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  await db
    .prepare('DELETE FROM leads WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .run()
  return c.json({ ok: true })
})

api.get('/claims', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const rows = await db
    .prepare(
      `SELECT c.id AS claim_id, c.status AS claim_status, c.pr_url AS claim_pr_url,
              c.expires_at AS claim_expires_at, c.created_at AS claim_created_at,
              c.updated_at AS claim_updated_at,
              ${FEED_COLUMNS}
       FROM claims c
       JOIN items i ON i.id = c.item_id
       JOIN repos r ON r.id = i.repo_id
       WHERE c.user_id = ? ORDER BY c.updated_at DESC LIMIT 100`
    )
    .bind(user.id)
    .all<ClaimRow>()
  return c.json({ claims: rows.results.map(mapClaim) })
})

const TIER_CAPS = [1, 3, 5] as const

api.post('/claims', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, ClaimInputSchema)
  const row = await db
    .prepare(
      `SELECT i.id, i.repo_id, i.state, i.tier, r.min_contributor_tier
       FROM items i JOIN repos r ON r.id = i.repo_id WHERE i.id = ? AND i.repo_id = ?`
    )
    .bind(input.itemId, input.repoId)
    .first<{
      id: string
      repo_id: string
      state: string
      tier: number
      min_contributor_tier: number
    }>()
  if (!row) throw new HTTPException(404, { message: 'Item not found' })
  if (row.state !== 'open') throw new HTTPException(409, { message: 'Item is not open' })

  const computedTier = user.verifiedContributions > 0 ? 2 : user.mergedPrs >= 3 ? 1 : 0
  const tier = Math.max(user.tier, computedTier)
  if (tier < Math.max(row.tier, row.min_contributor_tier)) {
    throw new HTTPException(403, {
      message: `This repository requires contributor tier ${Math.max(row.tier, row.min_contributor_tier)}`,
    })
  }

  const existing = await db
    .prepare(
      `SELECT id FROM claims WHERE user_id = ? AND item_id = ? AND status IN ('interested', 'pr-opened')`
    )
    .bind(user.id, input.itemId)
    .first<{ id: string }>()
  if (!existing) {
    const active = await db
      .prepare(
        `SELECT COUNT(*) AS count FROM claims
         WHERE user_id = ? AND status IN ('interested', 'pr-opened') AND datetime(expires_at) > datetime('now')`
      )
      .bind(user.id)
      .first<{ count: number }>()
    if ((active?.count ?? 0) >= TIER_CAPS[tier]) {
      throw new HTTPException(409, {
        message: `Tier ${tier} allows ${TIER_CAPS[tier]} active claim(s)`,
      })
    }
  }

  const now = new Date().toISOString()
  const expiresAt = new Date(Date.now() + 14 * 86_400_000).toISOString()
  await db
    .prepare(
      `INSERT INTO claims (id, user_id, repo_id, item_id, status, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'interested', ?, ?, ?)
       ON CONFLICT(user_id, item_id) DO UPDATE SET
         status = 'interested', expires_at = excluded.expires_at, updated_at = excluded.updated_at`
    )
    .bind(crypto.randomUUID(), user.id, input.repoId, input.itemId, expiresAt, now, now)
    .run()
  await db
    .prepare("UPDATE items SET state = 'claimed', updated_at = ? WHERE id = ?")
    .bind(now, input.itemId)
    .run()
  return c.json({ ok: true, expiresAt }, 201)
})

api.patch('/claims/:id', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, ClaimUpdateSchema)
  const row = await db
    .prepare("SELECT * FROM claims WHERE id = ? AND user_id = ? AND status != 'expired'")
    .bind(c.req.param('id'), user.id)
    .first<{ id: string; status: string; pr_url: string | null; item_id: string }>()
  if (!row) throw new HTTPException(404, { message: 'Claim not found' })
  const status = input.status ?? row.status
  await db
    .prepare('UPDATE claims SET status = ?, pr_url = ?, updated_at = ? WHERE id = ?')
    .bind(
      status,
      input.prUrl === undefined ? row.pr_url : input.prUrl,
      new Date().toISOString(),
      row.id
    )
    .run()
  if (status === 'dropped') {
    await db.prepare("UPDATE items SET state = 'open' WHERE id = ?").bind(row.item_id).run()
  } else if (status === 'merged') {
    await db.prepare("UPDATE items SET state = 'merged' WHERE id = ?").bind(row.item_id).run()
  }
  return c.json({ ok: true })
})

api.delete('/claims/:id', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const row = await db
    .prepare('SELECT item_id FROM claims WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .first<{ item_id: string }>()
  if (!row) throw new HTTPException(404, { message: 'Claim not found' })
  await db.prepare('DELETE FROM claims WHERE id = ?').bind(c.req.param('id')).run()
  await db.prepare("UPDATE items SET state = 'open' WHERE id = ?").bind(row.item_id).run()
  return c.json({ ok: true })
})

api.get('/notifications', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const rows = await db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
    .bind(user.id)
    .all<NotificationRow>()
  const unread = await db
    .prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read = 0')
    .bind(user.id)
    .first<{ count: number }>()
  return c.json({
    notifications: rows.results.map(mapNotification),
    unread: unread?.count ?? 0,
  })
})

api.post('/notifications/read', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, NotificationReadSchema)
  if (input.all) {
    await db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').bind(user.id).run()
  } else if ((input.ids ?? []).length > 0) {
    await db
      .prepare(
        `UPDATE notifications SET read = 1 WHERE user_id = ? AND id IN (${(input.ids ?? []).map(() => '?').join(', ')})`
      )
      .bind(user.id, ...(input.ids ?? []))
      .run()
  }
  return c.json({ ok: true })
})

api.get('/settings', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  let row = await db
    .prepare('SELECT * FROM notification_prefs WHERE user_id = ?')
    .bind(user.id)
    .first<SettingsRow>()
  if (!row) {
    const now = new Date().toISOString()
    await db
      .prepare(
        'INSERT INTO notification_prefs (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)'
      )
      .bind(crypto.randomUUID(), user.id, now, now)
      .run()
    row = await db
      .prepare('SELECT * FROM notification_prefs WHERE user_id = ?')
      .bind(user.id)
      .first<SettingsRow>()
  }
  return c.json({
    settings: {
      inApp: Boolean(row?.in_app ?? 1),
      push: Boolean(row?.push ?? 1),
      email: Boolean(row?.email ?? 0),
      dailyDigest: Boolean(row?.daily_digest ?? 1),
      perUserCap: row?.per_user_cap ?? 10,
    },
  })
})

api.put('/settings', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, SettingsSchema)
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO notification_prefs (id, user_id, in_app, push, email, daily_digest, per_user_cap, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET in_app = excluded.in_app, push = excluded.push,
         email = excluded.email, daily_digest = excluded.daily_digest,
         per_user_cap = excluded.per_user_cap, updated_at = excluded.updated_at`
    )
    .bind(
      crypto.randomUUID(),
      user.id,
      input.inApp ? 1 : 0,
      input.push ? 1 : 0,
      input.email ? 1 : 0,
      input.dailyDigest ? 1 : 0,
      input.perUserCap,
      now,
      now
    )
    .run()
  return c.json({ ok: true })
})

api.post('/push/subscribe', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const input = await readJson(c, PushSubscriptionSchema)
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO push_subscriptions (id, user_id, endpoint, keys, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, endpoint) DO UPDATE SET keys = excluded.keys, updated_at = excluded.updated_at`
    )
    .bind(crypto.randomUUID(), user.id, input.endpoint, JSON.stringify(input.keys), now, now)
    .run()
  return c.json({ ok: true }, 201)
})

api.delete('/push/subscribe', async (c) => {
  const db = requireDb(c)
  const user = requireUser(c)
  const endpoint = c.req.query('endpoint')
  if (!endpoint) throw new HTTPException(400, { message: 'endpoint is required' })
  await db
    .prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?')
    .bind(user.id, endpoint)
    .run()
  return c.json({ ok: true })
})

api.get('/health', async (c) => {
  const db = requireDb(c)
  const cached = await readCached<Awaited<ReturnType<typeof loadHealth>>>(c, 'status:health')
  if (cached) {
    setCacheHeaders(c, CACHE_TTL.health, true)
    return c.json(cached)
  }
  if (!c.get('user')) {
    c.header('Cache-Control', 'no-store')
    return c.json({ error: 'Sign in to query live ingestion status.' }, 401)
  }
  const payload = await loadHealth(db)
  setCacheHeaders(c, CACHE_TTL.health, false)
  await writeCached(c, 'status:health', CACHE_TTL.health, payload)
  return c.json(payload)
})

interface PresetRow {
  id: string
  name: string
  filters: string
  version: number
  created_at: string
  updated_at: string
}

interface WatchlistRow {
  id: string
  user_id: string
  name: string
  notify_mode: string
  created_at: string
  updated_at: string
}

interface LeadRow extends FeedRow {
  lead_id: string
  lead_status: string
  lead_pr_url: string | null
  lead_created_at: string
  lead_updated_at: string
}

interface ClaimRow extends FeedRow {
  claim_id: string
  claim_status: string
  claim_pr_url: string | null
  claim_expires_at: string
  claim_created_at: string
  claim_updated_at: string
}

interface NotificationRow {
  id: string
  watchlist_id: string
  item_id: string
  repo_id: string
  kind: string
  title: string
  body: string | null
  read: number
  created_at: string
}

interface SettingsRow {
  in_app: number
  push: number
  email: number
  daily_digest: number
  per_user_cap: number
}

function mapPreset(row: PresetRow): Preset {
  return {
    id: row.id,
    name: row.name,
    filters: JSON.parse(row.filters) as Record<string, unknown>,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function loadWatchlist(db: D1Database, row: WatchlistRow): Promise<Watchlist> {
  const items = await db
    .prepare('SELECT id, repo_id, preset_id FROM watchlist_items WHERE watchlist_id = ?')
    .bind(row.id)
    .all<{ id: string; repo_id: string; preset_id: string }>()
  return {
    id: row.id,
    name: row.name,
    notifyMode: row.notify_mode as Watchlist['notifyMode'],
    items: items.results.map((item) => ({
      id: item.id,
      repoId: item.repo_id,
      presetId: item.preset_id,
    })),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapLead(row: LeadRow): Lead {
  return {
    id: row.lead_id,
    repo: repoJson(row),
    item: rowToFeedItem(row, rowToHealth(row)),
    status: row.lead_status as Lead['status'],
    prUrl: row.lead_pr_url,
    createdAt: row.lead_created_at,
    updatedAt: row.lead_updated_at,
  }
}

function mapClaim(row: ClaimRow): Claim {
  return {
    id: row.claim_id,
    repo: repoJson(row),
    item: rowToFeedItem(row, rowToHealth(row)),
    status: row.claim_status as Claim['status'],
    prUrl: row.claim_pr_url,
    expiresAt: row.claim_expires_at,
    createdAt: row.claim_created_at,
    updatedAt: row.claim_updated_at,
  }
}

function mapNotification(row: NotificationRow): Notification {
  return {
    id: row.id,
    watchlistId: row.watchlist_id,
    itemId: row.item_id,
    repoId: row.repo_id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    read: Boolean(row.read),
    createdAt: row.created_at,
  }
}
