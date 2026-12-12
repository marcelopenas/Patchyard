export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetSeconds: number
}

/**
 * Fixed-window counter backed by KV. KV is eventually consistent, so the
 * counts are approximate; that is fine for protecting upstream quotas.
 */
export async function checkRateLimit(
  kv: KVNamespace | undefined,
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = Math.floor(Date.now() / 1000)
  const windowStart = Math.floor(now / windowSeconds) * windowSeconds
  const resetSeconds = windowStart + windowSeconds - now
  if (!kv) return { allowed: true, limit, remaining: limit, resetSeconds }

  const storageKey = `ratelimit:${key}:${windowStart}`
  const current = Number((await kv.get(storageKey)) ?? 0)
  const next = current + 1
  await kv.put(storageKey, String(next), { expirationTtl: windowSeconds + 60 })

  return {
    allowed: next <= limit,
    limit,
    remaining: Math.max(0, limit - next),
    resetSeconds,
  }
}
