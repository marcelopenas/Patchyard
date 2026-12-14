import { beforeEach, describe, expect, it } from 'vitest'
import { createTestDb } from './d1'
import { recomputeRepoComplexity, upsertItem, upsertRepo } from '../src/lib/store'

let db: D1Database

beforeEach(() => {
  db = createTestDb()
})

describe('feed metrics storage', () => {
  it('stores repository metrics and computes item complexity', async () => {
    const repoId = await upsertRepo(db, {
      owner: 'acme',
      name: 'auth',
      stars: 1200,
      forks: 60,
      watchers: 100,
      contributors: 20,
      sizeKb: 100_000,
      license: 'MIT',
      popularity: 72,
    })

    await upsertItem(db, {
      id: 'i1',
      repoId,
      kind: 'github-issue',
      source: 'github:acme/auth#1',
      provenance: 'detected',
      tier: 1,
      comments: 30,
      labels: ['security'],
      title: 'Fix token leak',
    })
    await upsertItem(db, {
      id: 'i2',
      repoId,
      kind: 'github-issue',
      source: 'github:acme/auth#2',
      provenance: 'detected',
      tier: 0,
      comments: 0,
      labels: ['good first issue'],
      title: 'Tidy docs',
    })

    const repo = await db
      .prepare(
        'SELECT forks, watchers, contributors, size_kb, license, popularity FROM repos WHERE id = ?'
      )
      .bind(repoId)
      .first()
    expect(repo).toEqual({
      forks: 60,
      watchers: 100,
      contributors: 20,
      size_kb: 100_000,
      license: 'MIT',
      popularity: 72,
    })

    const items = await db
      .prepare('SELECT id, complexity FROM items WHERE repo_id = ? ORDER BY id')
      .bind(repoId)
      .all<{ id: string; complexity: number }>()
    expect(items.results).toEqual([
      { id: 'i1', complexity: 4 },
      { id: 'i2', complexity: 1 },
    ])

    await upsertRepo(db, {
      owner: 'acme',
      name: 'auth',
      sizeKb: 1_000_000,
    })
    await recomputeRepoComplexity(db, repoId)
    const updated = await db
      .prepare('SELECT complexity FROM items WHERE id = ?')
      .bind('i1')
      .first<{ complexity: number }>()
    expect(updated?.complexity).toBe(5)
  })
})
