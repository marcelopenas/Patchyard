import { computeComplexity } from '@patchyard/shared'

export interface RepoInput {
  owner: string
  name: string
  githubId?: number
  description?: string | null
  language?: string | null
  stars?: number | null
  forks?: number | null
  watchers?: number | null
  contributors?: number | null
  sizeKb?: number | null
  license?: string | null
  popularity?: number | null
  htmlUrl?: string | null
  defaultBranch?: string | null
  topics?: string[]
  pushedAt?: string | null
  archived?: boolean
}

export interface ItemInput {
  id: string
  repoId: string
  kind: string
  source: string
  provenance: string
  state?: string
  tier?: number
  complexity?: number
  labels?: string[]
  ghsaId?: string | null
  cveId?: string | null
  severity?: string | null
  title?: string | null
  url?: string | null
  number?: number | null
  author?: string | null
  comments?: number
  createdAt?: string | null
  closedAt?: string | null
  detail?: string | null
  updatedAt?: string
}

export async function upsertRepo(db: D1Database, input: RepoInput): Promise<string> {
  const id = input.githubId ? String(input.githubId) : `gh:${input.owner}/${input.name}`
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO repos (id, owner, name, description, language, stars, html_url, default_branch,
                          topics, pushed_at, archived, fetched_at, forks, watchers, contributors,
                          size_kb, license, popularity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner, name) DO UPDATE SET
         description = COALESCE(excluded.description, repos.description),
         language = COALESCE(excluded.language, repos.language),
         stars = COALESCE(excluded.stars, repos.stars),
         html_url = COALESCE(excluded.html_url, repos.html_url),
         default_branch = COALESCE(excluded.default_branch, repos.default_branch),
         topics = COALESCE(excluded.topics, repos.topics),
         pushed_at = COALESCE(excluded.pushed_at, repos.pushed_at),
         archived = excluded.archived,
         fetched_at = CASE
           WHEN excluded.stars IS NOT NULL OR excluded.description IS NOT NULL THEN excluded.fetched_at
           ELSE repos.fetched_at
         END,
         forks = COALESCE(excluded.forks, repos.forks),
         watchers = COALESCE(excluded.watchers, repos.watchers),
         contributors = COALESCE(excluded.contributors, repos.contributors),
         size_kb = COALESCE(excluded.size_kb, repos.size_kb),
         license = COALESCE(excluded.license, repos.license),
         popularity = COALESCE(excluded.popularity, repos.popularity)`
    )
    .bind(
      id,
      input.owner,
      input.name,
      input.description ?? null,
      input.language ?? null,
      input.stars ?? null,
      input.htmlUrl ?? `https://github.com/${input.owner}/${input.name}`,
      input.defaultBranch ?? 'main',
      input.topics ? JSON.stringify(input.topics) : null,
      input.pushedAt ?? null,
      input.archived ? 1 : 0,
      now,
      input.forks ?? null,
      input.watchers ?? null,
      input.contributors ?? null,
      input.sizeKb ?? null,
      input.license ?? null,
      input.popularity ?? null
    )
    .run()

  const row = await db
    .prepare('SELECT id FROM repos WHERE owner = ? AND name = ?')
    .bind(input.owner, input.name)
    .first<{ id: string }>()
  if (!row) throw new Error(`Failed to upsert repository ${input.owner}/${input.name}`)
  return row.id
}

export async function upsertItem(db: D1Database, input: ItemInput): Promise<void> {
  const now = new Date().toISOString()
  let complexity = input.complexity
  if (complexity === undefined) {
    const repo = await db
      .prepare('SELECT size_kb, min_contributor_tier FROM repos WHERE id = ?')
      .bind(input.repoId)
      .first<{ size_kb: number | null; min_contributor_tier: number | null }>()
    complexity = computeComplexity({
      repoSizeKb: repo?.size_kb,
      itemTier: Math.max(input.tier ?? 0, repo?.min_contributor_tier ?? 0),
      comments: input.comments,
      labels: input.labels,
      kind: input.kind,
    })
  }
  await db
    .prepare(
      `INSERT INTO items (id, repo_id, kind, source, provenance, state, tier, complexity, labels,
                          ghsa_id, cve_id, severity, title, url, number, author, comments,
                          created_at, closed_at, detail, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = COALESCE(excluded.title, items.title),
         url = COALESCE(excluded.url, items.url),
         state = excluded.state,
         tier = excluded.tier,
         complexity = excluded.complexity,
         labels = COALESCE(excluded.labels, items.labels),
         ghsa_id = COALESCE(excluded.ghsa_id, items.ghsa_id),
         cve_id = COALESCE(excluded.cve_id, items.cve_id),
         severity = COALESCE(excluded.severity, items.severity),
         author = COALESCE(excluded.author, items.author),
         comments = excluded.comments,
         closed_at = COALESCE(excluded.closed_at, items.closed_at),
         detail = COALESCE(excluded.detail, items.detail),
         updated_at = excluded.updated_at`
    )
    .bind(
      input.id,
      input.repoId,
      input.kind,
      input.source,
      input.provenance,
      input.state ?? 'open',
      input.tier ?? 0,
      complexity,
      JSON.stringify(input.labels ?? []),
      input.ghsaId ?? null,
      input.cveId ?? null,
      input.severity ?? null,
      input.title ?? null,
      input.url ?? null,
      input.number ?? null,
      input.author ?? null,
      input.comments ?? 0,
      input.createdAt ?? now,
      input.closedAt ?? null,
      input.detail ?? null,
      input.updatedAt ?? now
    )
    .run()
}

export async function recomputeRepoComplexity(db: D1Database, repoId: string): Promise<void> {
  const repo = await db
    .prepare('SELECT size_kb, min_contributor_tier FROM repos WHERE id = ?')
    .bind(repoId)
    .first<{ size_kb: number | null; min_contributor_tier: number | null }>()
  if (!repo) return
  const items = await db
    .prepare('SELECT id, tier, comments, labels, kind FROM items WHERE repo_id = ?')
    .bind(repoId)
    .all<{
      id: string
      tier: number | null
      comments: number | null
      labels: string | null
      kind: string
    }>()
  const statements = items.results.map((item) => {
    let labels: string[] = []
    if (item.labels) {
      try {
        const parsed = JSON.parse(item.labels) as unknown
        if (Array.isArray(parsed))
          labels = parsed.filter((value): value is string => typeof value === 'string')
      } catch {
        labels = []
      }
    }
    const complexity = computeComplexity({
      repoSizeKb: repo.size_kb,
      itemTier: Math.max(item.tier ?? 0, repo.min_contributor_tier ?? 0),
      comments: item.comments,
      labels,
      kind: item.kind,
    })
    return db.prepare('UPDATE items SET complexity = ? WHERE id = ?').bind(complexity, item.id)
  })
  for (let index = 0; index < statements.length; index += 100) {
    await db.batch(statements.slice(index, index + 100))
  }
}
