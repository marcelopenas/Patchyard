import { describe, expect, it } from 'vitest'
import {
  decodeFeedCursor,
  encodeFeedCursor,
  feedFiltersToSearchParams,
  parseFeedFilters,
  safeFeedFilters,
} from './feed'

describe('feed filters', () => {
  it('applies defaults', () => {
    const filters = parseFeedFilters(new URLSearchParams())
    expect(filters).toMatchObject({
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
      limit: 50,
    })
  })

  it('parses comma-separated values and numbers', () => {
    const filters = parseFeedFilters(
      new URLSearchParams(
        'q=auth&languages=Rust,TypeScript,Rust&kinds=github-issue,advisory&starsMin=10&starsMax=500&commentsMin=2&commentsMax=20&activityDays=30&externalPrs=1&health=active&minComplexity=3&license=MIT&popularityMin=20&popularityMax=80&sort=stars&limit=10'
      )
    )
    expect(filters.languages).toEqual(['Rust', 'TypeScript'])
    expect(filters.kinds).toEqual(['github-issue', 'advisory'])
    expect(filters.starsMin).toBe(10)
    expect(filters.starsMax).toBe(500)
    expect(filters.commentsMin).toBe(2)
    expect(filters.commentsMax).toBe(20)
    expect(filters.activityDays).toBe(30)
    expect(filters.externalPrs).toBe(true)
    expect(filters.health).toBe('active')
    expect(filters.minComplexity).toBe(3)
    expect(filters.license).toBe('MIT')
    expect(filters.popularityMin).toBe(20)
    expect(filters.popularityMax).toBe(80)
    expect(filters.sort).toBe('stars')
    expect(filters.limit).toBe(10)
  })

  it('round-trips through search params', () => {
    const filters = parseFeedFilters(
      new URLSearchParams(
        'q=oauth&languages=Rust,Go&kinds=declared-need&provenance=declared&starsMin=5&starsMax=900&commentsMin=1&commentsMax=12&activityDays=90&externalPrs=1&engagement=public-pr&health=slow&minComplexity=2&license=Apache-2.0&popularityMin=10&popularityMax=90&sort=popularity&limit=25'
      )
    )
    expect(parseFeedFilters(feedFiltersToSearchParams(filters))).toEqual(filters)
  })

  it('rejects unsupported values', () => {
    expect(() => parseFeedFilters(new URLSearchParams('sort=ranked'))).toThrow()
    expect(() => parseFeedFilters(new URLSearchParams('health=dead'))).toThrow()
    expect(() => parseFeedFilters(new URLSearchParams('limit=500'))).toThrow()
  })

  it('falls back to defaults for malformed filters', () => {
    expect(safeFeedFilters(new URLSearchParams('sort=ranked&limit=500')).sort).toBe('match')
    expect(safeFeedFilters(new URLSearchParams('sort=ranked&limit=500')).limit).toBe(50)
  })

  it('encodes and decodes cursors', () => {
    expect(decodeFeedCursor(encodeFeedCursor(25))).toBe(25)
    expect(decodeFeedCursor('not-a-cursor')).toBe(0)
    expect(decodeFeedCursor(null)).toBe(0)
  })
})
