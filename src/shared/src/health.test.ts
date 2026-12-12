import { describe, expect, it } from 'vitest'
import { busFactor, daysBetween, deriveHealthState, externalPrMergeRate, median } from './health'

describe('median', () => {
  it('returns null for an empty list', () => {
    expect(median([])).toBeNull()
  })

  it('handles odd and even lengths', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 2, 3])).toBe(2.5)
  })
})

describe('busFactor', () => {
  it('returns null without commits', () => {
    expect(busFactor([])).toBeNull()
    expect(busFactor([0, 0])).toBeNull()
  })

  it('counts the fewest authors covering half of the commits', () => {
    expect(busFactor([50, 30, 20])).toBe(1)
    expect(busFactor([20, 20, 20, 20, 20])).toBe(3)
  })
})

describe('externalPrMergeRate', () => {
  it('returns null without closed PRs', () => {
    expect(externalPrMergeRate(0, 0)).toBeNull()
  })

  it('rounds to two decimals', () => {
    expect(externalPrMergeRate(2, 3)).toBe(0.67)
    expect(externalPrMergeRate(1, 4)).toBe(0.25)
  })
})

describe('deriveHealthState', () => {
  const now = new Date('2026-06-01T00:00:00Z')

  it('is active when commits and responses are recent', () => {
    expect(
      deriveHealthState({ lastCommitAt: '2026-05-20T00:00:00Z', medianResponseDays: 3 }, now)
    ).toBe('active')
  })

  it('is slow when commits are recent but responses are slow', () => {
    expect(
      deriveHealthState({ lastCommitAt: '2026-05-20T00:00:00Z', medianResponseDays: 30 }, now)
    ).toBe('slow')
  })

  it('is slow when commits are older than 30 days but within 180', () => {
    expect(
      deriveHealthState({ lastCommitAt: '2026-03-01T00:00:00Z', medianResponseDays: 2 }, now)
    ).toBe('slow')
  })

  it('is dormant after 180 days or without commits', () => {
    expect(
      deriveHealthState({ lastCommitAt: '2025-11-01T00:00:00Z', medianResponseDays: 1 }, now)
    ).toBe('dormant')
    expect(deriveHealthState({ lastCommitAt: null, medianResponseDays: 1 }, now)).toBe('dormant')
  })
})

describe('daysBetween', () => {
  it('never returns negative ages', () => {
    expect(daysBetween('2026-06-02T00:00:00Z', '2026-06-01T00:00:00Z')).toBe(0)
    expect(daysBetween('2026-05-30T00:00:00Z', '2026-06-01T00:00:00Z')).toBe(2)
  })
})
