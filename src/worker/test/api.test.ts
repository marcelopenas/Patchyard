import { hashPassword } from 'better-auth/crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AppBindings } from '../src/app-env'
import { app } from '../src/index'
import { warmPublicCache } from '../src/lib/warm-cache'
import { createTestDb } from './d1'

const now = Date.now()
const iso = (days: number) => new Date(now - days * 86_400_000).toISOString()

const health = (lastCommitDays: number, medianResponseDays: number) =>
  JSON.stringify({
    medianResponseDays,
    externalPrMergeRate: 0.5,
    externalPrsOpened: 10,
    externalPrsMerged: 5,
    busFactor: 2,
    lastCommitAt: iso(lastCommitDays),
    lastReleaseAt: iso(lastCommitDays + 10),
    openSecurityItems: 2,
    hasSecurityPolicy: true,
    hasContributing: true,
    hasCi: true,
    computedAt: iso(0),
  })

let db: D1Database
let env: AppBindings
let authHeaders: Record<string, string>

async function seed() {
  const run = (sql: string, ...values: unknown[]) =>
    db
      .prepare(sql)
      .bind(...values)
      .run()

  await run(
    `INSERT INTO users (id, login, email, avatar_url, profile_public)
     VALUES ('u1', 'alice', 'alice@example.com', null, 1)`
  )

  const repos = [
    {
      id: '1',
      owner: 'acme',
      name: 'auth',
      language: 'Rust',
      stars: 1200,
      pushed: 5,
      external: 1,
      engagement: 'public-pr',
      health: health(5, 2),
      forks: 80,
      watchers: 120,
      contributors: 40,
      sizeKb: 12_000,
      license: 'MIT',
      popularity: 65,
    },
    {
      id: '2',
      owner: 'slow',
      name: 'legacy',
      language: 'Python',
      stars: 40,
      pushed: 200,
      external: 0,
      engagement: 'private-advisory',
      health: health(200, 30),
      forks: 2,
      watchers: 5,
      contributors: 3,
      sizeKb: 800,
      license: null,
      popularity: 8,
    },
    {
      id: '3',
      owner: 'semgrep',
      name: 'rules',
      language: 'Go',
      stars: 500,
      pushed: 20,
      external: 1,
      engagement: 'public-pr',
      health: health(20, 1),
      forks: 30,
      watchers: 40,
      contributors: 12,
      sizeKb: 90_000,
      license: 'Apache-2.0',
      popularity: 45,
    },
  ]

  for (const repo of repos) {
    await run(
      `INSERT INTO repos (id, owner, name, description, language, stars, html_url, topics,
                          archived, external_prs, engagement, health_json, pushed_at, fetched_at,
                          forks, watchers, contributors, size_kb, license, popularity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      repo.id,
      repo.owner,
      repo.name,
      `${repo.owner} repository`,
      repo.language,
      repo.stars,
      `https://github.com/${repo.owner}/${repo.name}`,
      JSON.stringify([repo.language.toLowerCase()]),
      repo.external,
      repo.engagement,
      repo.health,
      iso(repo.pushed),
      iso(1),
      repo.forks,
      repo.watchers,
      repo.contributors,
      repo.sizeKb,
      repo.license,
      repo.popularity
    )
  }

  const items = [
    ['i1', '1', 'declared-need', 'declared', 'open', 0, 1, 'audit auth flow', 1, null],
    ['i2', '1', 'github-issue', 'detected', 'open', 1, 2, 'OAuth token leak', 2, 'security'],
    ['i3', '2', 'github-issue', 'detected', 'open', 2, 4, 'RCE in parser', 3, 'security'],
    ['i4', '3', 'detection-rule', 'detected', 'open', 0, 1, 'Semgrep rules', 4, null],
    ['i5', '1', 'github-issue', 'detected', 'closed', 1, 1, 'Fixed bug', 5, null],
  ] as const

  for (const [id, repoId, kind, provenance, state, tier, complexity, title, days, label] of items) {
    await run(
      `INSERT INTO items (id, repo_id, kind, source, provenance, state, tier, complexity, labels,
                          title, url, first_seen_at, created_at, updated_at, comments)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      id,
      repoId,
      kind,
      `github:${id}`,
      provenance,
      state,
      tier,
      complexity,
      JSON.stringify(label ? [label] : []),
      title,
      `https://github.com/acme/auth/issues/${id}`,
      iso(days),
      iso(days),
      iso(days)
    )
  }

  await run(
    `INSERT INTO advisories (id, ghsa_id, cve_id, summary, severity, html_url, published_at, updated_at)
     VALUES ('a1', 'GHSA-test', 'CVE-2026-0001', 'Test advisory', 'high', 'https://github.com/advisories/GHSA-test', ?, ?)`,
    iso(2),
    iso(1)
  )
}

const TEST_PASSWORD = 'correct-horse-battery'

beforeEach(async () => {
  db = createTestDb()
  env = {
    DB: db,
    ASSETS: {} as Fetcher,
    SESSION_SECRET: 'test-secret-0123456789abcdef0123456789',
    APP_URL: 'http://localhost:5173',
  }
  await seed()
  await db
    .prepare(
      `INSERT INTO accounts (id, user_id, provider_id, account_id, password)
       VALUES ('acc-u1', 'u1', 'credential', 'u1', ?)`
    )
    .bind(await hashPassword(TEST_PASSWORD))
    .run()
  authHeaders = await signIn()
})

function memoryKv(): KVNamespace {
  const store = new Map<string, string>()
  return {
    get: async (key: string, type?: string) => {
      const value = store.get(key)
      if (value === undefined) return null
      return type === 'json' ? JSON.parse(value) : value
    },
    put: async (key: string, value: string) => {
      store.set(key, String(value))
    },
    delete: async (key: string) => {
      store.delete(key)
    },
  } as unknown as KVNamespace
}

const request = (path: string, init: RequestInit = {}, extraHeaders: Record<string, string> = {}) =>
  app.request(
    `http://localhost:5173${path}`,
    { ...init, headers: { ...(init.headers as Record<string, string>), ...extraHeaders } },
    env
  )

function cookieHeader(response: Response): Record<string, string> {
  const cookies = response.headers.getSetCookie().map((cookie) => cookie.split(';')[0])
  return cookies.length > 0 ? { cookie: cookies.join('; ') } : {}
}

async function signIn(email = 'alice@example.com'): Promise<Record<string, string>> {
  const response = await request('/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
    body: JSON.stringify({ email, password: TEST_PASSWORD }),
  })
  expect(response.status).toBe(200)
  return cookieHeader(response)
}

describe('service health', () => {
  it('returns ok', async () => {
    const res = await request('/health')
    expect(res.status).toBe(200)
    expect((await res.json()) as { status: string }).toMatchObject({ status: 'ok' })
  })

  it('reports which sign-in methods are configured', async () => {
    const anonymous = (await (await request('/api/config')).json()) as {
      githubAuth: boolean
      emailPassword: boolean
    }
    expect(anonymous).toEqual({ githubAuth: false, emailPassword: true })

    const withGitHub = await app.request(
      'http://localhost:5173/api/config',
      {},
      { ...env, GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'secret' }
    )
    expect(await withGitHub.json()).toEqual({ githubAuth: true, emailPassword: true })
  })

  it('serves the SPA shell for navigation requests', async () => {
    const assets = {
      fetch: async () =>
        new Response('<!doctype html><div id="root"></div>', {
          headers: { 'content-type': 'text/html' },
        }),
    } as unknown as Fetcher
    const res = await app.request(
      'http://localhost/feed',
      { headers: { accept: 'text/html' } },
      { ...env, ASSETS: assets }
    )
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('id="root"')
  })

  it('keeps a JSON 404 for non-navigation requests', async () => {
    const res = await request('/feed')
    expect(res.status).toBe(404)
    expect(res.headers.get('content-type')).toContain('application/json')
  })
})

describe('feed API', () => {
  it('returns open items with repository data', async () => {
    const res = await request('/api/feed', {}, authHeaders)
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      items: Array<{ id: string; repo: { fullName: string }; healthState: string }>
      total: number
    }
    expect(body.total).toBe(4)
    expect(body.items.map((item) => item.id)).not.toContain('i5')
    expect(body.items[0].repo.fullName).toBe('acme/auth')
    expect(body.items.some((item) => item.repo.healthState === 'dormant')).toBe(true)
  })

  it('filters by language, kind, query, health, complexity, comments, popularity and license', async () => {
    const byLanguage = (await (
      await request('/api/feed?languages=Rust', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byLanguage.items.map((item) => item.id).sort()).toEqual(['i1', 'i2'])

    const byKind = (await (
      await request('/api/feed?kinds=github-issue', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byKind.items.map((item) => item.id).sort()).toEqual(['i2', 'i3'])

    const byQuery = (await (await request('/api/feed?q=oauth', {}, authHeaders)).json()) as {
      items: Array<{ id: string }>
    }
    expect(byQuery.items.map((item) => item.id)).toEqual(['i2'])

    const byHealth = (await (
      await request('/api/feed?health=dormant', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byHealth.items.map((item) => item.id)).toEqual(['i3'])

    const byActive = (await (await request('/api/feed?health=active', {}, authHeaders)).json()) as {
      items: Array<{ id: string }>
    }
    expect(byActive.items.map((item) => item.id).sort()).toEqual(['i1', 'i2', 'i4'])

    const byActivity = (await (
      await request('/api/feed?activityDays=30', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byActivity.items.map((item) => item.id).sort()).toEqual(['i1', 'i2', 'i4'])

    const byExternalPrs = (await (
      await request('/api/feed?externalPrs=1', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byExternalPrs.items.map((item) => item.id).sort()).toEqual(['i1', 'i2', 'i4'])

    const byStars = (await (
      await request('/api/feed?starsMin=1000&starsMax=2000', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byStars.items.map((item) => item.id).sort()).toEqual(['i1', 'i2'])

    const byComments = (await (
      await request('/api/feed?commentsMin=1', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byComments.items).toEqual([])

    const byZeroComments = (await (
      await request('/api/feed?commentsMax=0', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byZeroComments.items.map((item) => item.id).sort()).toEqual(['i1', 'i2', 'i3', 'i4'])

    const byComplexity = (await (
      await request('/api/feed?minComplexity=4', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byComplexity.items.map((item) => item.id)).toEqual(['i3'])

    const byPopularity = (await (
      await request('/api/feed?popularityMin=60', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byPopularity.items.map((item) => item.id).sort()).toEqual(['i1', 'i2'])

    const byLowPopularity = (await (
      await request('/api/feed?popularityMax=10', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byLowPopularity.items.map((item) => item.id)).toEqual(['i3'])

    const byLicense = (await (
      await request('/api/feed?license=Apache-2.0', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byLicense.items.map((item) => item.id)).toEqual(['i4'])

    const byNoLicense = (await (
      await request('/api/feed?license=none', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byNoLicense.items.map((item) => item.id)).toEqual(['i3'])

    const byOtherLicense = (await (
      await request('/api/feed?license=other', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
    }
    expect(byOtherLicense.items).toEqual([])
  })

  it('sorts and paginates with an opaque cursor', async () => {
    const first = (await (
      await request('/api/feed?limit=2&sort=stars', {}, authHeaders)
    ).json()) as {
      items: Array<{ id: string }>
      total: number
      cursor: string | null
    }
    expect(first.items.map((item) => item.id)).toEqual(['i1', 'i2'])
    expect(first.cursor).toBeTruthy()

    const second = (await (
      await request(`/api/feed?limit=2&sort=stars&cursor=${first.cursor}`, {}, authHeaders)
    ).json()) as { items: Array<{ id: string }>; cursor: string | null }
    expect(second.items.map((item) => item.id)).toEqual(['i4', 'i3'])
    expect(second.cursor).toBeNull()
  })

  it('rejects invalid filters', async () => {
    const res = await request('/api/feed?sort=ranked', {}, authHeaders)
    expect(res.status).toBe(400)
  })
})

describe('repository and advisory API', () => {
  it('returns a repository with its items', async () => {
    const res = await request('/api/repos/acme/auth', {}, authHeaders)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { repo: { fullName: string }; items: unknown[] }
    expect(body.repo.fullName).toBe('acme/auth')
    expect(body.items).toHaveLength(3)
  })

  it('returns 404 for an unknown repository', async () => {
    expect((await request('/api/repos/nope/nope', {}, authHeaders)).status).toBe(404)
  })

  it('lists advisories', async () => {
    const res = await request('/api/advisories', {}, authHeaders)
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      advisories: Array<{ ghsaId: string; severity: string }>
      total: number
    }
    expect(body.total).toBe(1)
    expect(body.advisories[0]).toMatchObject({ ghsaId: 'GHSA-test', severity: 'high' })
  })
})

describe('sessions and account API', () => {
  it('returns null user when signed out', async () => {
    const body = (await (await request('/api/me')).json()) as { user: null }
    expect(body.user).toBeNull()
  })

  it('requires a session for private routes', async () => {
    expect((await request('/api/presets')).status).toBe(401)
  })

  it('exposes rate-limit headers and caches public advisories', async () => {
    env = { ...env, KV: memoryKv() }
    const first = await request('/api/advisories', {}, authHeaders)
    expect(first.headers.get('ratelimit-limit')).toBe('600')
    expect(first.headers.get('x-cache')).toBe('MISS')
    const second = await request('/api/advisories')
    expect(second.status).toBe(200)
    expect(second.headers.get('ratelimit-limit')).toBe('120')
    expect(second.headers.get('x-cache')).toBe('HIT')
  })

  it('warms the public cache for anonymous readers', async () => {
    env = { ...env, KV: memoryKv() }
    await warmPublicCache(env)

    const feed = await request('/api/feed')
    expect(feed.status).toBe(200)
    expect(feed.headers.get('x-cache')).toBe('HIT')

    const trailingQuery = await request('/api/feed?')
    expect(trailingQuery.status).toBe(200)

    const explicitDefault = await request('/api/feed?sort=match')
    expect(explicitDefault.status).toBe(200)
    expect(explicitDefault.headers.get('x-cache')).toBe('HIT')

    const filtered = await request('/api/feed?languages=Rust')
    expect(filtered.status).toBe(401)

    const advisories = await request('/api/advisories')
    expect(advisories.status).toBe(200)
    expect(advisories.headers.get('x-cache')).toBe('HIT')
  })

  it('serves anonymous data only from cache', async () => {
    expect((await request('/api/feed')).status).toBe(401)
    expect((await request('/api/advisories')).status).toBe(401)
    expect((await request('/api/repos/acme/auth')).status).toBe(401)
    expect((await request('/api/users/alice')).status).toBe(401)
  })

  it('signs up with email and password through better-auth', async () => {
    const response = await request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
      body: JSON.stringify({
        name: 'newuser',
        email: 'newuser@example.com',
        password: 'a-long-enough-password',
      }),
    })
    expect(response.status).toBe(200)
    const headers = cookieHeader(response)
    const me = (await (await request('/api/me', {}, headers)).json()) as {
      user: { login: string; email: string }
    }
    expect(me.user.login).toBe('newuser')
    expect(me.user.email).toBe('newuser@example.com')
  })

  it('rejects a wrong password', async () => {
    const response = await request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'not-the-password' }),
    })
    expect(response.status).toBe(401)
  })

  it('signs out and clears the session', async () => {
    const headers = await signIn()
    const signOut = await request(
      '/api/auth/sign-out',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
      },
      headers
    )
    expect(signOut.status).toBe(200)
    const me = (await (await request('/api/me', {}, headers)).json()) as { user: null }
    expect(me.user).toBeNull()
  })

  it('rejects mutations without the CSRF header', async () => {
    const headers = await signIn()
    const res = await request(
      '/api/presets',
      { method: 'POST', body: JSON.stringify({ name: 'Rust', filters: {} }) },
      headers
    )
    expect(res.status).toBe(403)
  })

  it('creates and lists presets with a session', async () => {
    const headers = await signIn()
    const create = await request(
      '/api/presets',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-patchyard-request': '1' },
        body: JSON.stringify({
          name: 'Rust auth',
          filters: { languages: ['Rust'], sort: 'newest' },
        }),
      },
      headers
    )
    expect(create.status).toBe(201)
    const created = (await create.json()) as {
      preset: { id: string; filters: { languages: string[] } }
    }
    expect(created.preset.filters.languages).toEqual(['Rust'])

    const list = (await (await request('/api/presets', {}, headers)).json()) as {
      presets: Array<{ name: string }>
    }
    expect(list.presets[0].name).toBe('Rust auth')
  })

  it('saves bookmarks without claiming the item or blocking other users', async () => {
    const aliceHeaders = await signIn()
    const save = (headers: Record<string, string>, body: unknown) =>
      request(
        '/api/leads',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-patchyard-request': '1' },
          body: JSON.stringify(body),
        },
        headers
      )

    expect((await save(aliceHeaders, { repoId: '1', itemId: 'i1' })).status).toBe(201)
    expect((await save(aliceHeaders, { repoId: '1', itemId: 'i1' })).status).toBe(201)

    const state = await db
      .prepare('SELECT state FROM items WHERE id = ?')
      .bind('i1')
      .first<{ state: string }>()
    expect(state?.state).toBe('open')

    const aliceList = (await (await request('/api/leads', {}, aliceHeaders)).json()) as {
      leads: Array<{ id: string; item: { id: string }; savedAt: string }>
    }
    expect(aliceList.leads).toHaveLength(1)
    expect(aliceList.leads[0]?.item.id).toBe('i1')
    expect(aliceList.leads[0]?.savedAt).toBeTruthy()

    await db
      .prepare(
        `INSERT INTO users (id, login, email, profile_public)
         VALUES ('u2', 'bob', 'bob@example.com', 0)`
      )
      .run()
    await db
      .prepare(
        `INSERT INTO accounts (id, user_id, provider_id, account_id, password)
         VALUES ('acc-u2', 'u2', 'credential', 'u2', ?)`
      )
      .bind(await hashPassword(TEST_PASSWORD))
      .run()
    const bobHeaders = await signIn('bob@example.com')
    expect((await save(bobHeaders, { repoId: '1', itemId: 'i1' })).status).toBe(201)

    const bobList = (await (await request('/api/leads', {}, bobHeaders)).json()) as {
      leads: Array<{ item: { id: string } }>
    }
    expect(bobList.leads).toHaveLength(1)
    expect(bobList.leads[0]?.item.id).toBe('i1')

    const remove = await request(
      `/api/leads/${aliceList.leads[0]?.id}`,
      { method: 'DELETE', headers: { 'x-patchyard-request': '1' } },
      aliceHeaders
    )
    expect(remove.status).toBe(200)
    const empty = (await (await request('/api/leads', {}, aliceHeaders)).json()) as {
      leads: unknown[]
    }
    expect(empty.leads).toHaveLength(0)
    const bobStill = (await (await request('/api/leads', {}, bobHeaders)).json()) as {
      leads: unknown[]
    }
    expect(bobStill.leads).toHaveLength(1)
  })
})

describe('public profile API', () => {
  it('gates anonymous profiles but hides email from authenticated visitors', async () => {
    env = { ...env, KV: memoryKv() }

    const anon = await request('/api/users/bob')
    expect(anon.status).toBe(401)

    await db
      .prepare(
        `INSERT INTO users (id, login, email, profile_public)
         VALUES ('u2', 'bob', 'bob@example.com', 1)`
      )
      .run()

    const viaAlice = (await (await request('/api/users/bob', {}, authHeaders)).json()) as {
      user: { email: string }
    }
    expect(viaAlice.user.email).toBe('')
    expect('tier' in viaAlice.user).toBe(false)
    expect('verifiedContributions' in viaAlice.user).toBe(false)
    expect('mergedPrs' in viaAlice.user).toBe(false)

    const cachedAnon = (await (await request('/api/users/bob')).json()) as {
      user: { email: string }
    }
    expect(cachedAnon.user.email).toBe('')

    const self = (await (await request('/api/users/alice', {}, authHeaders)).json()) as {
      user: { email: string }
    }
    expect(self.user.email).toBe('alice@example.com')
  })
})
