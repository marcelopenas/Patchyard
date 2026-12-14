import type { Context } from 'hono'
import type { AppEnv } from '../app-env'

const CACHE_VERSION = 'v3'

/** Long enough to survive between hourly cron runs, short enough to stay fresh. */
export const CACHE_TTL = {
  feed: 2 * 60 * 60,
  advisories: 2 * 60 * 60,
  repo: 60 * 60,
  health: 2 * 60 * 60,
} as const

export function cacheStorageKey(key: string): string {
  return `cache:${CACHE_VERSION}:${key}`
}

export async function readCached<T>(c: Context<AppEnv>, key: string): Promise<T | null> {
  const kv = c.env.KV
  if (!kv) return null
  try {
    return (await kv.get(cacheStorageKey(key), 'json')) as T | null
  } catch (error) {
    console.warn('KV cache read failed', error)
    return null
  }
}

export async function writeCache<T>(
  kv: KVNamespace | undefined,
  key: string,
  ttlSeconds: number,
  value: T
): Promise<void> {
  if (!kv) return
  try {
    await kv.put(cacheStorageKey(key), JSON.stringify(value), {
      // KV requires an expirationTtl of at least 60 seconds.
      expirationTtl: Math.max(60, ttlSeconds),
    })
  } catch (error) {
    console.warn('KV cache write failed', error)
  }
}

export async function writeCached<T>(
  c: Context<AppEnv>,
  key: string,
  ttlSeconds: number,
  value: T
): Promise<void> {
  await writeCache(c.env.KV, key, ttlSeconds, value)
}

export function setCacheHeaders(c: Context<AppEnv>, ttlSeconds: number, hit: boolean): void {
  const maxAge = Math.max(1, Math.floor(ttlSeconds / 2))
  c.header('Cache-Control', `public, max-age=${maxAge}, stale-while-revalidate=${ttlSeconds}`)
  c.header('X-Cache', hit ? 'HIT' : 'MISS')
}
