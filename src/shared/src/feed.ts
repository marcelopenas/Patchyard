import * as v from 'valibot'
import { ENGAGEMENT_MODES, HEALTH_STATES, ITEM_KINDS, PROVENANCES } from './domain'
import { COMPLEXITY_MAX, POPULARITY_MAX } from './metrics'

export const FEED_SORTS = ['match', 'newest', 'stars', 'popularity', 'activity'] as const
export const DEFAULT_FEED_LIMIT = 50
export const MAX_FEED_LIMIT = 100

export const FeedFiltersSchema = v.object({
  q: v.optional(v.pipe(v.string(), v.maxLength(200)), ''),
  languages: v.optional(v.array(v.pipe(v.string(), v.maxLength(50))), []),
  kinds: v.optional(v.array(v.picklist(ITEM_KINDS)), []),
  provenance: v.optional(v.picklist(['all', ...PROVENANCES]), 'all'),
  starsMin: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0)), 0),
  starsMax: v.optional(v.nullable(v.pipe(v.number(), v.integer(), v.minValue(0))), null),
  commentsMin: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0)), 0),
  commentsMax: v.optional(v.nullable(v.pipe(v.number(), v.integer(), v.minValue(0))), null),
  activityDays: v.optional(v.nullable(v.picklist([7, 30, 90])), null),
  externalPrs: v.optional(v.boolean(), false),
  engagement: v.optional(v.picklist(['all', ...ENGAGEMENT_MODES]), 'all'),
  health: v.optional(v.picklist(['all', ...HEALTH_STATES]), 'all'),
  minComplexity: v.optional(
    v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(COMPLEXITY_MAX)),
    0
  ),
  license: v.optional(v.pipe(v.string(), v.maxLength(64)), 'all'),
  popularityMin: v.optional(
    v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(POPULARITY_MAX)),
    0
  ),
  popularityMax: v.optional(
    v.nullable(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(POPULARITY_MAX))),
    null
  ),
  sort: v.optional(v.picklist(FEED_SORTS), 'match'),
  limit: v.optional(
    v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_FEED_LIMIT)),
    DEFAULT_FEED_LIMIT
  ),
})

export type FeedFilters = v.InferOutput<typeof FeedFiltersSchema>

const DEFAULT_FILTERS: FeedFilters = {
  q: '',
  languages: [],
  kinds: [],
  provenance: 'all',
  starsMin: 0,
  starsMax: null,
  commentsMin: 0,
  commentsMax: null,
  activityDays: null,
  externalPrs: false,
  engagement: 'all',
  health: 'all',
  minComplexity: 0,
  license: 'all',
  popularityMin: 0,
  popularityMax: null,
  sort: 'match',
  limit: DEFAULT_FEED_LIMIT,
}

function csv(value: string | null): string[] {
  if (!value) return []
  return [
    ...new Set(
      value
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)
    ),
  ]
}

function numeric(value: string | null): number | undefined {
  if (value === null || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function nullableNumeric(value: string | null): number | null | undefined {
  if (value === null || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function parseFeedFilters(params: URLSearchParams): FeedFilters {
  return v.parse(FeedFiltersSchema, {
    q: params.get('q')?.trim() ?? '',
    languages: csv(params.get('languages')),
    kinds: csv(params.get('kinds')),
    provenance: params.get('provenance') ?? undefined,
    starsMin: numeric(params.get('starsMin')),
    starsMax: nullableNumeric(params.get('starsMax')),
    commentsMin: numeric(params.get('commentsMin')),
    commentsMax: nullableNumeric(params.get('commentsMax')),
    activityDays: numeric(params.get('activityDays')),
    externalPrs: params.get('externalPrs') === '1',
    engagement: params.get('engagement') ?? undefined,
    health: params.get('health') ?? undefined,
    minComplexity: numeric(params.get('minComplexity')),
    license: params.get('license') ?? undefined,
    popularityMin: numeric(params.get('popularityMin')),
    popularityMax: nullableNumeric(params.get('popularityMax')),
    sort: params.get('sort') ?? undefined,
    limit: numeric(params.get('limit')),
  })
}

export function safeFeedFilters(params: URLSearchParams): FeedFilters {
  const parsed = v.safeParse(FeedFiltersSchema, {
    q: params.get('q')?.trim() ?? '',
    languages: csv(params.get('languages')),
    kinds: csv(params.get('kinds')),
    provenance: params.get('provenance') ?? undefined,
    starsMin: numeric(params.get('starsMin')),
    starsMax: nullableNumeric(params.get('starsMax')),
    commentsMin: numeric(params.get('commentsMin')),
    commentsMax: nullableNumeric(params.get('commentsMax')),
    activityDays: numeric(params.get('activityDays')),
    externalPrs: params.get('externalPrs') === '1',
    engagement: params.get('engagement') ?? undefined,
    health: params.get('health') ?? undefined,
    minComplexity: numeric(params.get('minComplexity')),
    license: params.get('license') ?? undefined,
    popularityMin: numeric(params.get('popularityMin')),
    popularityMax: nullableNumeric(params.get('popularityMax')),
    sort: params.get('sort') ?? undefined,
    limit: numeric(params.get('limit')),
  })
  return parsed.success ? parsed.output : DEFAULT_FILTERS
}

export function feedFiltersToSearchParams(filters: FeedFilters): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.q) params.set('q', filters.q)
  if (filters.languages.length > 0) params.set('languages', filters.languages.join(','))
  if (filters.kinds.length > 0) params.set('kinds', filters.kinds.join(','))
  if (filters.provenance !== 'all') params.set('provenance', filters.provenance)
  if (filters.starsMin > 0) params.set('starsMin', String(filters.starsMin))
  if (filters.starsMax !== null) params.set('starsMax', String(filters.starsMax))
  if (filters.commentsMin > 0) params.set('commentsMin', String(filters.commentsMin))
  if (filters.commentsMax !== null) params.set('commentsMax', String(filters.commentsMax))
  if (filters.activityDays !== null) params.set('activityDays', String(filters.activityDays))
  if (filters.externalPrs) params.set('externalPrs', '1')
  if (filters.engagement !== 'all') params.set('engagement', filters.engagement)
  if (filters.health !== 'all') params.set('health', filters.health)
  if (filters.minComplexity > 0) params.set('minComplexity', String(filters.minComplexity))
  if (filters.license !== 'all') params.set('license', filters.license)
  if (filters.popularityMin > 0) params.set('popularityMin', String(filters.popularityMin))
  if (filters.popularityMax !== null) params.set('popularityMax', String(filters.popularityMax))
  if (filters.sort !== 'match') params.set('sort', filters.sort)
  if (filters.limit !== DEFAULT_FEED_LIMIT) params.set('limit', String(filters.limit))
  return params
}

export function encodeFeedCursor(offset: number): string {
  return btoa(`offset:${Math.max(0, Math.trunc(offset))}`)
}

export function decodeFeedCursor(cursor: string | null | undefined): number {
  if (!cursor) return 0
  try {
    const decoded = atob(cursor)
    if (!decoded.startsWith('offset:')) return 0
    const offset = Number(decoded.slice('offset:'.length))
    return Number.isInteger(offset) && offset >= 0 ? offset : 0
  } catch {
    return 0
  }
}

export function feedFiltersFromRecord(record: Record<string, unknown>): FeedFilters {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined || value === null || value === '' || value === false) continue
    if (Array.isArray(value)) {
      if (value.length > 0) params.set(key, value.join(','))
    } else if (value === true) {
      params.set(key, '1')
    } else {
      params.set(key, String(value))
    }
  }
  return safeFeedFilters(params)
}

export function feedFiltersToRecord(filters: FeedFilters): Record<string, unknown> {
  const record: Record<string, unknown> = {}
  for (const [key, value] of feedFiltersToSearchParams(filters)) {
    record[key] = value
  }
  return record
}
