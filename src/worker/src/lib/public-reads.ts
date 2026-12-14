import type { Advisory, FeedFilters, FeedItem, RepoSummary } from '@patchyard/shared'
import { encodeFeedCursor } from '@patchyard/shared'
import { buildFeedQuery, FEED_SELECT } from './feed-query'
import { type FeedRow, type RepoRow, rowToFeedItem, rowToHealth, rowToRepo } from './rows'

export interface FeedPayload {
  items: FeedItem[]
  total: number
  cursor: string | null
}

export function mapFeed(rows: FeedRow[]): FeedItem[] {
  return rows.map((row) => rowToFeedItem(row, rowToHealth(row)))
}

export async function loadRepoRow(
  db: D1Database,
  owner: string,
  name: string
): Promise<RepoRow | null> {
  return db
    .prepare(
      `SELECT id, owner, name, description, language, stars, html_url, topics, archived,
              external_prs, engagement, forks, watchers, contributors, size_kb, license,
              popularity, health_json, declared_json, pushed_at, fetched_at
       FROM repos WHERE owner = ? COLLATE NOCASE AND name = ? COLLATE NOCASE`
    )
    .bind(owner, name)
    .first<RepoRow>()
}

export function repoJson(row: RepoRow): RepoSummary {
  return rowToRepo(row, rowToHealth(row))
}

export async function loadFeed(
  db: D1Database,
  filters: FeedFilters,
  offset: number
): Promise<FeedPayload> {
  const { where, order, params } = buildFeedQuery(filters)

  const totalRow = await db
    .prepare(
      `SELECT COUNT(*) AS count FROM items i JOIN repos r ON r.id = i.repo_id WHERE ${where}`
    )
    .bind(...params)
    .first<{ count: number }>()

  const rows = await db
    .prepare(`${FEED_SELECT} WHERE ${where} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .bind(...params, filters.limit, offset)
    .all<FeedRow>()

  const total = totalRow?.count ?? 0
  const items = mapFeed(rows.results)
  const nextOffset = offset + items.length
  return {
    items,
    total,
    cursor: nextOffset < total ? encodeFeedCursor(nextOffset) : null,
  }
}

export async function loadRepo(
  db: D1Database,
  owner: string,
  name: string
): Promise<{ repo: RepoSummary; items: FeedItem[] } | null> {
  const repo = await loadRepoRow(db, owner, name)
  if (!repo) return null

  const rows = await db
    .prepare(`${FEED_SELECT} WHERE i.repo_id = ? ORDER BY i.first_seen_at DESC LIMIT 100`)
    .bind(repo.id)
    .all<FeedRow>()

  return { repo: repoJson(repo), items: mapFeed(rows.results) }
}

export async function loadAdvisories(
  db: D1Database,
  severity: string | undefined,
  limit: number,
  offset: number
): Promise<{ advisories: Advisory[]; total: number; cursor: string | null }> {
  const clauses = severity ? 'WHERE a.severity = ? COLLATE NOCASE' : ''
  const params = severity ? [severity] : []

  const total = await db
    .prepare(`SELECT COUNT(*) AS count FROM advisories a ${clauses}`)
    .bind(...params)
    .first<{ count: number }>()

  const rows = await db
    .prepare(
      `SELECT a.id AS advisory_id, a.ghsa_id, a.cve_id, a.summary, a.severity,
              a.html_url, a.published_at, a.updated_at, a.repo_id,
              r.id AS id, r.owner, r.name, r.description, r.language, r.stars, r.html_url AS repo_html_url,
              r.topics, r.archived, r.external_prs, r.engagement, r.forks, r.watchers,
              r.contributors, r.size_kb, r.license, r.popularity, r.health_json,
              r.declared_json, r.pushed_at, r.fetched_at
       FROM advisories a LEFT JOIN repos r ON r.id = a.repo_id
       ${clauses}
       ORDER BY a.published_at DESC LIMIT ? OFFSET ?`
    )
    .bind(...params, limit, offset)
    .all<Record<string, unknown>>()

  const advisories: Advisory[] = rows.results.map((row) => {
    const repo = row.id
      ? repoJson({
          id: row.id as string,
          owner: row.owner as string,
          name: row.name as string,
          description: row.description as string | null,
          language: row.language as string | null,
          stars: row.stars as number | null,
          forks: row.forks as number | null,
          watchers: row.watchers as number | null,
          contributors: row.contributors as number | null,
          size_kb: row.size_kb as number | null,
          license: row.license as string | null,
          popularity: row.popularity as number | null,
          html_url: (row.repo_html_url as string | null) ?? null,
          topics: row.topics as string | null,
          archived: row.archived as number | null,
          external_prs: row.external_prs as number | null,
          engagement: row.engagement as string | null,
          health_json: row.health_json as string | null,
          declared_json: row.declared_json as string | null,
          pushed_at: row.pushed_at as string | null,
          fetched_at: row.fetched_at as string,
        })
      : null
    return {
      id: row.advisory_id as string,
      ghsaId: row.ghsa_id as string,
      cveId: row.cve_id as string | null,
      summary: row.summary as string,
      severity: row.severity as string,
      htmlUrl: row.html_url as string,
      publishedAt: row.published_at as string,
      updatedAt: row.updated_at as string,
      repo,
    }
  })

  const totalCount = total?.count ?? 0
  const nextOffset = offset + advisories.length
  return {
    advisories,
    total: totalCount,
    cursor: nextOffset < totalCount ? encodeFeedCursor(nextOffset) : null,
  }
}

export async function loadHealth(db: D1Database): Promise<{
  repos: number
  items: number
  openItems: number
}> {
  const stats = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM repos) AS repos,
         (SELECT COUNT(*) FROM items) AS items,
         (SELECT COUNT(*) FROM items WHERE state = 'open') AS open_items`
    )
    .first<{ repos: number; items: number; open_items: number }>()
  return {
    repos: stats?.repos ?? 0,
    items: stats?.items ?? 0,
    openItems: stats?.open_items ?? 0,
  }
}
