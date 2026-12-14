import { computePopularity, parseSecurityHelpFile } from '@patchyard/shared'
import { parse as parseYaml } from 'yaml'
import type { AppBindings } from '../app-env'
import { applyDeclaration } from './declarations'
import { GitHubClient } from './github'
import { computeHealth } from './health'
import { recomputeRepoComplexity, upsertItem, upsertRepo } from './store'

const JOBS = ['issues', 'advisories', 'health', 'declared', 'matching'] as const

// GitHub search allows 30 requests/minute. The issues job makes up to 50
// searches, so pace them instead of bursting into a secondary rate limit.
const SEARCH_DELAY_MS = 2200

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
export type JobName = (typeof JOBS)[number]

const SEARCH_LANGUAGES = [
  'Rust',
  'TypeScript',
  'Python',
  'Go',
  'JavaScript',
  'Java',
  'C',
  'C++',
  'Ruby',
  'PHP',
] as const

const SEARCH_LABELS = [
  'label:security',
  'label:vulnerability',
  'label:hardening',
  'label:"help wanted" security',
  'label:"good first issue" security',
] as const

interface CursorState {
  [key: string]: number | string | null
}

async function readState(
  db: D1Database,
  id: string
): Promise<{ cursor: CursorState; lastRun: string } | null> {
  const row = await db
    .prepare('SELECT cursor, last_run FROM ingest_state WHERE id = ?')
    .bind(`job:${id}`)
    .first<{ cursor: string | null; last_run: string }>()
  if (!row) return null
  let cursor: CursorState = {}
  if (row.cursor) {
    try {
      cursor = JSON.parse(row.cursor) as CursorState
    } catch {
      cursor = {}
    }
  }
  return { cursor, lastRun: row.last_run }
}

async function writeState(db: D1Database, id: string, cursor: CursorState): Promise<void> {
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO ingest_state (id, cursor, last_run, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET cursor = excluded.cursor, last_run = excluded.last_run, updated_at = excluded.updated_at`
    )
    .bind(`job:${id}`, JSON.stringify(cursor), now, now)
    .run()
}

export async function nextJob(db: D1Database): Promise<JobName> {
  for (const job of JOBS) {
    const state = await readState(db, job)
    if (!state) return job
  }
  const row = await db
    .prepare("SELECT id FROM ingest_state WHERE id LIKE 'job:%' ORDER BY last_run ASC LIMIT 1")
    .first<{ id: string }>()
  const name = row?.id.replace('job:', '') as JobName | undefined
  return name && JOBS.includes(name) ? name : 'declared'
}

function issueTier(labels: string[]): number {
  const normalized = labels.map((label) => label.toLowerCase())
  if (normalized.some((label) => label.includes('vulnerability') || label.includes('security'))) {
    return 1
  }
  return 0
}

function configuredRepos(value: string | undefined): Array<[string, string]> {
  return (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => entry.split('/'))
    .filter((parts): parts is [string, string] => Boolean(parts[0] && parts[1]))
}

async function refreshDeclared(
  db: D1Database,
  client: GitHubClient,
  declaredRepos: string | undefined
): Promise<void> {
  const repos = await db
    .prepare(
      `SELECT id, owner, name FROM repos
       WHERE verified = 1 OR declared_json IS NOT NULL
       ORDER BY fetched_at ASC LIMIT 10`
    )
    .all<{ id: string; owner: string; name: string }>()

  const targets = [...repos.results]
  const seen = new Set(targets.map((repo) => `${repo.owner}/${repo.name}`.toLowerCase()))

  for (const [owner, name] of configuredRepos(declaredRepos)) {
    const key = `${owner}/${name}`.toLowerCase()
    if (seen.has(key)) continue
    try {
      const githubRepo = await client.getRepo(owner, name)
      let contributors = 0
      try {
        contributors = await client.getContributorCount(githubRepo.owner.login, githubRepo.name)
      } catch (error) {
        console.warn(`Contributor lookup failed for ${owner}/${name}`, error)
      }
      const id = await upsertRepo(db, {
        owner: githubRepo.owner.login,
        name: githubRepo.name,
        githubId: githubRepo.id,
        description: githubRepo.description,
        language: githubRepo.language,
        stars: githubRepo.stargazers_count,
        forks: githubRepo.forks_count,
        watchers: githubRepo.watchers_count,
        contributors,
        sizeKb: githubRepo.size,
        license: githubRepo.license,
        popularity: computePopularity({
          stars: githubRepo.stargazers_count,
          forks: githubRepo.forks_count,
          watchers: githubRepo.watchers_count,
          contributors,
        }),
        htmlUrl: githubRepo.html_url,
        defaultBranch: githubRepo.default_branch,
        topics: githubRepo.topics,
        pushedAt: githubRepo.pushed_at,
        archived: githubRepo.archived,
      })
      targets.unshift({ id, owner: githubRepo.owner.login, name: githubRepo.name })
      seen.add(key)
    } catch (error) {
      console.warn(`Could not load configured repository ${owner}/${name}`, error)
    }
  }

  for (const repo of targets) {
    const content = await client.getFile(repo.owner, repo.name, '.github/security-help.yml')
    if (!content) continue
    const parsed = parseSecurityHelpFile(parseYaml(content))
    if (!parsed.success) {
      console.warn(`Invalid security-help.yml for ${repo.owner}/${repo.name}`)
      continue
    }
    await applyDeclaration(db, repo, parsed.output)
  }
}

async function refreshIssues(
  db: D1Database,
  client: GitHubClient,
  cursor: CursorState
): Promise<CursorState> {
  const languageIndex = Math.min(Number(cursor.languageIndex ?? 0), SEARCH_LANGUAGES.length - 1)
  const language = SEARCH_LANGUAGES[languageIndex]

  for (const [index, labelQuery] of SEARCH_LABELS.entries()) {
    const query = `is:issue is:open archived:false ${labelQuery} language:"${language}"`
    const result = await client.searchIssues(query, 30)
    for (const issue of result.items) {
      const { owner, name } = issue
      const repoId = await upsertRepo(db, { owner, name, language })
      const labels = issue.labels
      await upsertItem(db, {
        id: `issue:${repoId}:${issue.number}`,
        repoId,
        kind: 'github-issue',
        source: `github:${owner}/${name}#${issue.number}`,
        provenance: 'detected',
        state: issue.state === 'closed' ? 'closed' : 'open',
        tier: issueTier(labels),
        labels,
        title: issue.title,
        url: issue.url,
        number: issue.number,
        author: issue.author,
        comments: issue.comments,
        createdAt: issue.createdAt,
        closedAt: issue.closedAt,
        updatedAt: issue.updatedAt,
      })
    }
    if (index < SEARCH_LABELS.length - 1) await sleep(SEARCH_DELAY_MS)
  }

  return { languageIndex: (languageIndex + 1) % SEARCH_LANGUAGES.length }
}

async function refreshHealth(db: D1Database, client: GitHubClient): Promise<void> {
  const repos = await db
    .prepare(
      `SELECT id, owner, name FROM repos
       WHERE fetched_at < datetime('now', '-24 hours')
          OR size_kb IS NULL
          OR popularity IS NULL
       ORDER BY fetched_at ASC LIMIT 20`
    )
    .all<{ id: string; owner: string; name: string }>()

  for (const repo of repos.results) {
    try {
      const data = await client.getRepoHealth(repo.owner, repo.name)
      let contributors = 0
      try {
        contributors = await client.getContributorCount(repo.owner, repo.name)
      } catch (error) {
        console.warn(`Contributor lookup failed for ${repo.owner}/${repo.name}`, error)
      }
      const open = await db
        .prepare(
          "SELECT COUNT(*) AS count FROM items WHERE repo_id = ? AND state = 'open' AND kind IN ('github-issue', 'advisory')"
        )
        .bind(repo.id)
        .first<{ count: number }>()
      const computed = computeHealth(data, repo.owner, open?.count ?? 0, contributors)
      const now = new Date().toISOString()
      await db
        .prepare(
          `UPDATE repos SET stars = ?, language = COALESCE(?, language), pushed_at = ?,
           archived = ?, health_json = ?, fetched_at = ?, forks = ?, watchers = ?,
           contributors = ?, size_kb = ?, license = COALESCE(?, license), popularity = ?
           WHERE id = ?`
        )
        .bind(
          computed.repo.stars,
          computed.repo.language,
          computed.repo.pushedAt,
          computed.repo.archived ? 1 : 0,
          JSON.stringify(computed.health),
          now,
          computed.repo.forks,
          computed.repo.watchers,
          computed.repo.contributors,
          computed.repo.sizeKb,
          computed.repo.license,
          computed.repo.popularity,
          repo.id
        )
        .run()
      await recomputeRepoComplexity(db, repo.id)
    } catch (error) {
      console.warn(`Health refresh failed for ${repo.owner}/${repo.name}`, error)
      await db
        .prepare('UPDATE repos SET fetched_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), repo.id)
        .run()
    }
  }
}

async function refreshAdvisories(
  db: D1Database,
  client: GitHubClient,
  cursor: CursorState
): Promise<CursorState> {
  const after = typeof cursor.cursor === 'string' ? cursor.cursor : null
  const page = await client.listAdvisories(after, 50)
  for (const advisory of page.advisories) {
    await db
      .prepare(
        `INSERT INTO advisories (id, ghsa_id, cve_id, summary, severity, html_url, published_at, updated_at, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'github')
         ON CONFLICT(ghsa_id) DO UPDATE SET
           cve_id = excluded.cve_id,
           summary = excluded.summary,
           severity = excluded.severity,
           html_url = excluded.html_url,
           published_at = excluded.published_at,
           updated_at = excluded.updated_at`
      )
      .bind(
        advisory.ghsa_id,
        advisory.ghsa_id,
        advisory.cve_id,
        advisory.summary,
        advisory.severity,
        advisory.html_url,
        advisory.published_at,
        advisory.updated_at
      )
      .run()
  }
  return { cursor: page.endCursor }
}

async function matchNotifications(db: D1Database): Promise<void> {
  const watchlists = await db
    .prepare(
      `SELECT w.id, w.user_id FROM watchlists w
       WHERE w.notify_mode != 'off'`
    )
    .all<{ id: string; user_id: string }>()

  for (const watchlist of watchlists.results) {
    const candidates = await db
      .prepare(
        `SELECT DISTINCT i.id, i.title, i.kind, i.repo_id, r.owner, r.name
         FROM watchlist_items wi
         JOIN items i ON i.repo_id = wi.repo_id
         JOIN repos r ON r.id = i.repo_id
         WHERE wi.watchlist_id = ?
           AND i.state = 'open'
           AND NOT EXISTS (
             SELECT 1 FROM notifications n
             WHERE n.watchlist_id = ? AND n.item_id = i.id
           )
         ORDER BY i.first_seen_at DESC
         LIMIT 20`
      )
      .bind(watchlist.id, watchlist.id)
      .all<{
        id: string
        title: string | null
        kind: string
        repo_id: string
        owner: string
        name: string
      }>()

    for (const item of candidates.results) {
      await db
        .prepare(
          `INSERT INTO notifications (id, user_id, watchlist_id, item_id, repo_id, kind, title, body)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          crypto.randomUUID(),
          watchlist.user_id,
          watchlist.id,
          item.id,
          item.repo_id,
          item.kind,
          `${item.owner}/${item.name}: ${item.title ?? 'New item'}`,
          null
        )
        .run()
    }
  }
}

async function runJob(
  db: D1Database,
  state: JobName,
  client: GitHubClient,
  cursor: CursorState,
  declaredRepos: string | undefined
): Promise<void> {
  switch (state) {
    case 'declared':
      await refreshDeclared(db, client, declaredRepos)
      await writeState(db, state, cursor)
      break
    case 'issues':
      await writeState(db, state, await refreshIssues(db, client, cursor))
      break
    case 'health':
      await refreshHealth(db, client)
      await writeState(db, state, cursor)
      break
    case 'advisories':
      await writeState(db, state, await refreshAdvisories(db, client, cursor))
      break
    case 'matching':
      await matchNotifications(db)
      await writeState(db, state, cursor)
      break
  }
}

export async function runIngestion(env: AppBindings, job?: JobName): Promise<JobName> {
  const db = env.DB
  const state = job ?? (await nextJob(db))
  const previous = await readState(db, state)
  const cursor = previous?.cursor ?? {}
  const client = new GitHubClient(env.GITHUB_API_TOKEN, { kv: env.KV })

  if (!env.GITHUB_API_TOKEN && state !== 'matching') {
    // Patchyard reads GitHub exclusively through GraphQL, which has no anonymous access.
    console.warn(
      `Skipping ${state} ingestion: GITHUB_API_TOKEN is not configured. Set it in src/worker/.dev.vars or with \`wrangler secret put\`.`
    )
    await writeState(db, state, cursor)
    return state
  }

  await runJob(db, state, client, cursor, env.DECLARED_REPOS)
  return state
}
