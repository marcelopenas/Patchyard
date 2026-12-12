import { beforeEach, describe, expect, it } from 'vitest'
import { expireClaims } from '../src/lib/ingest'
import { createTestDb } from './d1'

let db: D1Database

const past = new Date(Date.now() - 86_400_000).toISOString()
const future = new Date(Date.now() + 86_400_000).toISOString()

async function seedClaim(userId: string, claimId: string, expiresAt: string) {
  await db
    .prepare(
      `INSERT INTO claims (id, user_id, repo_id, item_id, status, expires_at)
       VALUES (?, ?, 'r1', 'i1', 'interested', ?)`
    )
    .bind(claimId, userId, expiresAt)
    .run()
}

beforeEach(async () => {
  db = createTestDb()
  await db.exec(`
    INSERT INTO users (id, login, email) VALUES ('u1', 'alice', 'alice@example.com');
    INSERT INTO users (id, login, email) VALUES ('u2', 'bob', 'bob@example.com');
    INSERT INTO repos (id, owner, name, fetched_at) VALUES ('r1', 'acme', 'auth', datetime('now'));
    INSERT INTO items (id, repo_id, kind, source, provenance, state)
      VALUES ('i1', 'r1', 'github-issue', 'github:acme/auth#1', 'detected', 'claimed');
  `)
})

describe('claim expiry', () => {
  it('expires stale claims and reopens their items', async () => {
    await seedClaim('u1', 'c1', past)

    await expireClaims(db)

    const claim = await db
      .prepare('SELECT status FROM claims WHERE id = ?')
      .bind('c1')
      .first<{ status: string }>()
    expect(claim?.status).toBe('expired')

    const item = await db
      .prepare('SELECT state FROM items WHERE id = ?')
      .bind('i1')
      .first<{ state: string }>()
    expect(item?.state).toBe('open')
  })

  it('keeps an item claimed while another claim is still active', async () => {
    await seedClaim('u1', 'c1', past)
    await seedClaim('u2', 'c2', future)

    await expireClaims(db)

    const item = await db
      .prepare('SELECT state FROM items WHERE id = ?')
      .bind('i1')
      .first<{ state: string }>()
    expect(item?.state).toBe('claimed')
  })
})
