import { describe, expect, it } from 'vitest'
import { COMPLEXITY_MAX, COMPLEXITY_MIN, computeComplexity, computePopularity } from './metrics'

describe('computeComplexity', () => {
  it('returns a 1–5 scale from size, difficulty, comments and labels', () => {
    expect(computeComplexity({ repoSizeKb: 100, itemTier: 0, comments: 0 })).toBe(1)
    expect(computeComplexity({ repoSizeKb: 10_000, itemTier: 1, comments: 0 })).toBe(3)
    expect(computeComplexity({ repoSizeKb: 100_000, itemTier: 1, comments: 10 })).toBe(4)
    expect(computeComplexity({ repoSizeKb: 1_000_000, itemTier: 2, comments: 30 })).toBe(
      COMPLEXITY_MAX
    )
    expect(
      computeComplexity({ repoSizeKb: 0, itemTier: 0, comments: 0, labels: ['good first issue'] })
    ).toBe(COMPLEXITY_MIN)
  })
})

describe('computePopularity', () => {
  it('aggregates contributors, stars, forks and watchers on a 0–100 scale', () => {
    expect(computePopularity({})).toBe(0)
    const small = computePopularity({
      stars: 40,
      forks: 5,
      watchers: 5,
      contributors: 3,
    })
    const large = computePopularity({
      stars: 50_000,
      forks: 5_000,
      watchers: 2_000,
      contributors: 500,
    })
    expect(small).toBeGreaterThan(0)
    expect(large).toBeGreaterThan(small)
    expect(large).toBeLessThanOrEqual(100)
  })
})
