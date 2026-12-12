export interface RepoInput {
  owner: string
  name: string
  githubId?: number
  description?: string | null
  language?: string | null
  stars?: number | null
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
                          topics, pushed_at, archived, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner, name) DO UPDATE SET
         description = COALESCE(excluded.description, repos.description),
         language = COALESCE(excluded.language, repos.language),
         stars = COALESCE(excluded.stars, repos.stars),
         html_url = COALESCE(excluded.html_url, repos.html_url),
         default_branch = COALESCE(excluded.default_branch, repos.default_branch),
         topics = COALESCE(excluded.topics, repos.topics),
         pushed_at = COALESCE(excluded.pushed_at, repos.pushed_at),
         archived = excluded.archived,
         fetched_at = excluded.fetched_at`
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
      now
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
  await db
    .prepare(
      `INSERT INTO items (id, repo_id, kind, source, provenance, state, tier, labels, ghsa_id,
                          cve_id, severity, title, url, number, author, comments, created_at,
                          closed_at, detail, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = COALESCE(excluded.title, items.title),
         url = COALESCE(excluded.url, items.url),
         state = excluded.state,
         tier = excluded.tier,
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
