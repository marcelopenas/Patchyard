import type { SessionUser } from '@patchyard/shared'

interface UserRow {
  id: string
  login: string
  email: string
  avatar_url: string | null
  tier: number
  verified_contributions: number
  merged_prs: number
  top_languages: string | null
}

export async function loadUser(db: D1Database, userId: string): Promise<SessionUser | null> {
  const row = await db
    .prepare(
      `SELECT id, login, email, avatar_url, tier, verified_contributions, merged_prs, top_languages
       FROM users WHERE id = ?`
    )
    .bind(userId)
    .first<UserRow>()

  if (!row) return null
  return {
    id: row.id,
    login: row.login,
    email: row.email,
    avatarUrl: row.avatar_url,
    tier: row.tier,
    verifiedContributions: row.verified_contributions,
    mergedPrs: row.merged_prs,
    topLanguages: row.top_languages ? (JSON.parse(row.top_languages) as string[]) : [],
  }
}
