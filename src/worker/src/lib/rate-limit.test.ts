import { describe, expect, it } from 'vitest'
import { checkRateLimit } from './rate-limit'

function memoryKv(): KVNamespace {
  const store = new Map<string, string>()
  return {
    get: async (key: string) => store.get(key) ?? null,
    put: async (key: string, value: string) => {
      store.set(key, String(value))
    },
  } as unknown as KVNamespace
}

describe('checkRateLimit', () => {
  it('allows requests up to the limit and then blocks', async () => {
    const kv = memoryKv()
    const first = await checkRateLimit(kv, 'ip:1.2.3.4', 2, 60)
    const second = await checkRateLimit(kv, 'ip:1.2.3.4', 2, 60)
    const third = await checkRateLimit(kv, 'ip:1.2.3.4', 2, 60)

    expect(first).toMatchObject({ allowed: true, remaining: 1 })
    expect(second).toMatchObject({ allowed: true, remaining: 0 })
    expect(third.allowed).toBe(false)
  })

  it('keeps separate budgets per identity', async () => {
    const kv = memoryKv()
    await checkRateLimit(kv, 'user:a', 1, 60)
    const other = await checkRateLimit(kv, 'user:b', 1, 60)
    expect(other.allowed).toBe(true)
  })

  it('fails open without KV', async () => {
    const result = await checkRateLimit(undefined, 'ip:1', 1, 60)
    expect(result.allowed).toBe(true)
  })
})
