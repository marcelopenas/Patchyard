import { describe, expect, it } from 'vitest'
import type { GraphQLHealth } from './github'
import { computeHealth } from './health'

function graphqlHealth(overrides: Partial<GraphQLHealth['repository']> = {}): GraphQLHealth {
  return {
    repository: {
      stargazerCount: 1200,
      forkCount: 60,
      watchers: { totalCount: 100 },
      diskUsage: 25_000,
      licenseInfo: { spdxId: 'MIT', name: 'MIT License' },
      pushedAt: '2026-05-30T00:00:00Z',
      isArchived: false,
      primaryLanguage: { name: 'Rust' },
      security: { oid: 'a' },
      contributing: { oid: 'b' },
      workflows: { entries: [{ name: 'ci.yml' }] },
      releases: { nodes: [{ publishedAt: '2026-05-01T00:00:00Z' }] },
      pullRequests: {
        nodes: [
          {
            createdAt: '2026-05-01T00:00:00Z',
            mergedAt: '2026-05-10T00:00:00Z',
            author: { login: 'external' },
            reviews: { nodes: [{ createdAt: '2026-05-03T00:00:00Z' }] },
          },
          {
            createdAt: '2026-05-02T00:00:00Z',
            mergedAt: null,
            author: { login: 'other' },
            reviews: { nodes: [] },
          },
          {
            createdAt: '2026-05-02T00:00:00Z',
            mergedAt: '2026-05-03T00:00:00Z',
            author: { login: 'owner' },
            reviews: { nodes: [{ createdAt: '2026-05-02T12:00:00Z' }] },
          },
        ],
      },
      defaultBranchRef: {
        target: {
          history: {
            nodes: [
              { author: { user: { login: 'alice' } } },
              { author: { user: { login: 'alice' } } },
              { author: { user: { login: 'bob' } } },
            ],
          },
        },
      },
      ...overrides,
    },
  }
}

describe('computeHealth', () => {
  it('computes health from GraphQL data and excludes owner PRs', () => {
    const result = computeHealth(graphqlHealth(), 'owner', 3, 20, new Date('2026-06-01T00:00:00Z'))
    expect(result.repo).toMatchObject({
      stars: 1200,
      language: 'Rust',
      pushedAt: '2026-05-30T00:00:00Z',
      archived: false,
      forks: 60,
      watchers: 100,
      sizeKb: 25_000,
      license: 'MIT',
      contributors: 20,
    })
    expect(result.repo.popularity).toBeGreaterThan(0)
    expect(result.health.externalPrsOpened).toBe(2)
    expect(result.health.externalPrsMerged).toBe(1)
    expect(result.health.externalPrMergeRate).toBe(0.5)
    expect(result.health.medianResponseDays).toBe(2)
    expect(result.health.busFactor).toBe(1)
    expect(result.health.hasSecurityPolicy).toBe(true)
    expect(result.health.hasContributing).toBe(true)
    expect(result.health.hasCi).toBe(true)
    expect(result.health.openSecurityItems).toBe(3)
    expect(result.health.lastReleaseAt).toBe('2026-05-01T00:00:00Z')
    expect(result.health.computedAt).toBe('2026-06-01T00:00:00.000Z')
  })

  it('handles missing repository data', () => {
    expect(() => computeHealth({ repository: null }, 'owner', 0)).toThrow('Repository not found')
  })
})
