import type { SessionUser } from '@patchyard/shared'

interface UserRow {
  id: string
  login: string
  email: string
  avatar_url: string | null
}

export async function loadUser(db: D1Database, userId: string): Promise<SessionUser | null> {
  const row = await db
    .prepare(`SELECT id, login, email, avatar_url FROM users WHERE id = ?`)
    .bind(userId)
    .first<UserRow>()

  if (!row) return null
  return {
    id: row.id,
    login: row.login,
    email: row.email,
    avatarUrl: row.avatar_url,
  }
}
