import type { Context } from 'hono'
import type { AppEnv } from '../app-env'

const CACHE_VERSION = 'v1'

/**
 * Cache a public JSON payload in KV. Returns fresh data on miss and falls back
 * to the producer whenever KV is unavailable or throws.
 */
export async function cachedJson<T>(
  c: Context<AppEnv>,
  key: string,
  ttlSeconds: number,
  produce: () => Promise<T>
): Promise<T> {
  const kv = c.env.KV
  const maxAge = Math.max(1, Math.floor(ttlSeconds / 2))
  c.header('Cache-Control', `public, max-age=${maxAge}, stale-while-revalidate=${ttlSeconds}`)

  if (!kv) return produce()

  const storageKey = `cache:${CACHE_VERSION}:${key}`
  try {
    const hit = await kv.get(storageKey, 'json')
    if (hit) {
      c.header('X-Cache', 'HIT')
      return hit as T
    }
  } catch (error) {
    console.warn('KV cache read failed', error)
  }

  const value = await produce()
  c.header('X-Cache', 'MISS')
  try {
    // KV requires an expirationTtl of at least 60 seconds.
    await kv.put(storageKey, JSON.stringify(value), {
      expirationTtl: Math.max(60, ttlSeconds),
    })
  } catch (error) {
    console.warn('KV cache write failed', error)
  }
  return value
}
