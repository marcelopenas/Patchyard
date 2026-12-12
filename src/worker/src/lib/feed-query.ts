import type { FeedFilters } from '@patchyard/shared'
import { healthStateToCondition } from './rows'

export interface FeedQueryParts {
  where: string
  order: string
  params: unknown[]
  orderParams: unknown[]
}

function likeTerm(value: string): string {
  return `%${value.replace(/[\\%_]/g, (character) => `\\${character}`)}%`
}

export function buildFeedQuery(filters: FeedFilters, fitLanguages: string[] = []): FeedQueryParts {
  const clauses: string[] = ["i.state = 'open'"]
  const params: unknown[] = []

  if (filters.q) {
    clauses.push(
      "(i.title LIKE ? ESCAPE '\\' OR i.source LIKE ? ESCAPE '\\' OR r.name LIKE ? ESCAPE '\\' OR r.owner LIKE ? ESCAPE '\\' OR r.description LIKE ? ESCAPE '\\')"
    )
    const term = likeTerm(filters.q)
    params.push(term, term, term, term, term)
  }

  if (filters.languages.length > 0) {
    clauses.push(`r.language IN (${filters.languages.map(() => '?').join(', ')})`)
    params.push(...filters.languages)
  }

  if (filters.kinds.length > 0) {
    clauses.push(`i.kind IN (${filters.kinds.map(() => '?').join(', ')})`)
    params.push(...filters.kinds)
  }

  if (filters.provenance !== 'all') {
    clauses.push('i.provenance = ?')
    params.push(filters.provenance)
  }

  if (filters.starsMin > 0) {
    clauses.push('COALESCE(r.stars, 0) >= ?')
    params.push(filters.starsMin)
  }

  if (filters.starsMax !== null) {
    clauses.push('COALESCE(r.stars, 0) <= ?')
    params.push(filters.starsMax)
  }

  if (filters.activityDays !== null) {
    clauses.push("r.pushed_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', ?)")
    params.push(`-${filters.activityDays} days`)
  }

  if (filters.externalPrs) {
    clauses.push('r.external_prs = 1')
  }

  if (filters.engagement !== 'all') {
    clauses.push('r.engagement = ?')
    params.push(filters.engagement)
  }

  if (filters.health !== 'all') {
    clauses.push(`(${healthStateToCondition(filters.health)})`)
  }

  if (filters.minTier > 0) {
    clauses.push('i.tier >= ?')
    params.push(filters.minTier)
  }

  const orderParams: unknown[] = []
  let order: string
  switch (filters.sort) {
    case 'newest':
      order = 'i.first_seen_at DESC, i.id DESC'
      break
    case 'stars':
      order = 'COALESCE(r.stars, 0) DESC, i.first_seen_at DESC, i.id DESC'
      break
    case 'activity':
      order = 'r.pushed_at DESC, i.first_seen_at DESC, i.id DESC'
      break
    default: {
      const fit =
        fitLanguages.length > 0
          ? `CASE WHEN r.language IN (${fitLanguages.map(() => '?').join(', ')}) THEN 0 ELSE 1 END, `
          : ''
      if (fitLanguages.length > 0) orderParams.push(...fitLanguages)
      order = `CASE i.provenance WHEN 'declared' THEN 0 ELSE 1 END, ${fit}i.first_seen_at DESC, i.id DESC`
    }
  }

  return {
    where: clauses.join(' AND '),
    order,
    params,
    orderParams,
  }
}

export const FEED_COLUMNS = `
    i.id AS item_id,
    i.repo_id AS item_repo_id,
    i.kind,
    i.source,
    i.provenance,
    i.first_seen_at,
    i.state,
    i.tier,
    i.labels,
    i.ghsa_id,
    i.cve_id,
    i.severity,
    i.updated_at,
    i.title,
    i.url,
    i.number,
    i.author,
    i.comments,
    i.created_at,
    i.detail,
    r.id AS id,
    r.owner,
    r.name,
    r.description,
    r.language,
    r.stars,
    r.html_url,
    r.topics,
    r.archived,
    r.external_prs,
    r.engagement,
    r.min_contributor_tier,
    r.health_json,
    r.declared_json,
    r.pushed_at,
    r.fetched_at
`

export const FEED_SELECT = `
  SELECT ${FEED_COLUMNS}
  FROM items i
  JOIN repos r ON r.id = i.repo_id
`
