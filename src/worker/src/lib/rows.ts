import type {
  DeclaredHelp,
  FeedItem,
  HealthState,
  ItemKind,
  ItemState,
  Provenance,
  RepoHealth,
  RepoSummary,
} from '@patchyard/shared'
import { deriveHealthState } from '@patchyard/shared'

export interface RepoRow {
  id: string
  owner: string
  name: string
  description: string | null
  language: string | null
  stars: number | null
  forks: number | null
  watchers: number | null
  contributors: number | null
  size_kb: number | null
  license: string | null
  popularity: number | null
  html_url: string | null
  topics: string | null
  archived: number | null
  external_prs: number | null
  engagement: string | null
  health_json: string | null
  declared_json: string | null
  pushed_at: string | null
  fetched_at: string
}

export interface ItemRow {
  id: string
  repo_id: string
  kind: string
  source: string
  provenance: string
  first_seen_at: string
  state: string
  complexity: number
  labels: string | null
  ghsa_id: string | null
  cve_id: string | null
  severity: string | null
  updated_at: string
  title: string | null
  url: string | null
  number: number | null
  author: string | null
  comments: number | null
  created_at: string | null
  detail: string | null
}

export interface FeedRow extends ItemRow, RepoRow {
  item_id: string
  item_repo_id: string
}

function parseJson<T>(value: string | null): T | null {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

export function rowToRepo(row: RepoRow, health: RepoHealth | null, now = new Date()): RepoSummary {
  return {
    id: row.id,
    owner: row.owner,
    name: row.name,
    fullName: `${row.owner}/${row.name}`,
    description: row.description,
    language: row.language,
    stars: row.stars ?? 0,
    forks: row.forks ?? 0,
    watchers: row.watchers ?? 0,
    contributors: row.contributors ?? 0,
    sizeKb: row.size_kb ?? 0,
    license: row.license,
    popularity: row.popularity ?? 0,
    htmlUrl: row.html_url ?? `https://github.com/${row.owner}/${row.name}`,
    topics: parseJson<string[]>(row.topics) ?? [],
    archived: Boolean(row.archived),
    externalPrs: row.external_prs === null ? null : Boolean(row.external_prs),
    engagement: (row.engagement as RepoSummary['engagement']) ?? null,
    health,
    healthState: deriveHealthState(
      {
        lastCommitAt: health?.lastCommitAt ?? row.pushed_at,
        medianResponseDays: health?.medianResponseDays ?? null,
      },
      now
    ),
    declared: parseJson<DeclaredHelp>(row.declared_json),
    pushedAt: row.pushed_at,
    fetchedAt: row.fetched_at,
  }
}

export function rowToHealth(row: RepoRow): RepoHealth | null {
  return parseJson<RepoHealth>(row.health_json)
}

export function rowToFeedItem(row: FeedRow, health: RepoHealth | null, now = new Date()): FeedItem {
  const repo = rowToRepo(row, health, now)
  return {
    id: row.item_id,
    repo,
    kind: row.kind as ItemKind,
    title: row.title ?? row.source,
    url: row.url,
    source: row.source,
    provenance: row.provenance as Provenance,
    state: row.state as ItemState,
    complexity: row.complexity,
    labels: parseJson<string[]>(row.labels) ?? [],
    linkedGHSA: row.ghsa_id,
    linkedCVE: row.cve_id,
    severity: row.severity,
    author: row.author,
    comments: row.comments ?? 0,
    detail: row.detail,
    firstSeen: row.first_seen_at,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  }
}

export function healthStateToCondition(state: HealthState): string {
  const lastCommit = "datetime(json_extract(r.health_json, '$.lastCommitAt'))"
  switch (state) {
    case 'active':
      return `${lastCommit} >= datetime('now', '-30 days') AND json_extract(r.health_json, '$.medianResponseDays') <= 14`
    case 'dormant':
      return `(json_extract(r.health_json, '$.lastCommitAt') IS NULL OR ${lastCommit} < datetime('now', '-180 days'))`
    case 'slow':
      return `NOT (${lastCommit} >= datetime('now', '-30 days') AND json_extract(r.health_json, '$.medianResponseDays') <= 14) AND ${lastCommit} >= datetime('now', '-180 days')`
  }
}
