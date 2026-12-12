import { type FeedFilters, type SessionUser } from '@patchyard/shared'
import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import * as v from 'valibot'
import type { AppEnv } from '../app-env'

export function requireDb(c: Context<AppEnv>): D1Database {
  if (!c.env?.DB) throw new HTTPException(503, { message: 'Database binding is not configured' })
  return c.env.DB
}

export function requireUser(c: Context<AppEnv>): SessionUser {
  const user = c.get('user')
  if (!user) throw new HTTPException(401, { message: 'Sign in with GitHub to continue' })
  return user
}

export async function readJson<T>(c: Context<AppEnv>, schema: v.GenericSchema<T>): Promise<T> {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    throw new HTTPException(400, { message: 'Request body must be valid JSON' })
  }
  const result = v.safeParse(schema, body)
  if (!result.success) {
    const message = result.issues[0]?.message ?? 'Invalid request body'
    throw new HTTPException(400, { message })
  }
  return result.output
}

export const PresetInputSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
  filters: v.record(v.string(), v.unknown()),
})

export const WatchlistInputSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
  notifyMode: v.optional(v.picklist(['off', 'instant', 'daily']), 'daily'),
  items: v.optional(
    v.array(
      v.object({
        repoId: v.pipe(v.string(), v.minLength(1)),
        presetId: v.pipe(v.string(), v.minLength(1)),
      })
    ),
    []
  ),
})

export const WatchlistUpdateSchema = v.object({
  name: v.optional(v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80))),
  notifyMode: v.optional(v.picklist(['off', 'instant', 'daily'])),
})

export const WatchlistItemInputSchema = v.object({
  repoId: v.pipe(v.string(), v.minLength(1)),
  presetId: v.pipe(v.string(), v.minLength(1)),
})

export const LeadInputSchema = v.object({
  repoId: v.pipe(v.string(), v.minLength(1)),
  itemId: v.pipe(v.string(), v.minLength(1)),
  status: v.optional(
    v.picklist(['saved', 'interested', 'pr-opened', 'merged', 'dropped']),
    'saved'
  ),
  prUrl: v.optional(v.nullable(v.pipe(v.string(), v.url())), null),
})

export const LeadUpdateSchema = v.object({
  status: v.optional(v.picklist(['saved', 'interested', 'pr-opened', 'merged', 'dropped'])),
  prUrl: v.optional(v.nullable(v.pipe(v.string(), v.url()))),
})

export const ClaimInputSchema = v.object({
  repoId: v.pipe(v.string(), v.minLength(1)),
  itemId: v.pipe(v.string(), v.minLength(1)),
})

export const ClaimUpdateSchema = v.object({
  status: v.optional(v.picklist(['interested', 'pr-opened', 'merged', 'dropped'])),
  prUrl: v.optional(v.nullable(v.pipe(v.string(), v.url()))),
})

export const SettingsSchema = v.object({
  inApp: v.optional(v.boolean(), true),
  push: v.optional(v.boolean(), true),
  email: v.optional(v.boolean(), false),
  dailyDigest: v.optional(v.boolean(), true),
  perUserCap: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(100)), 10),
})

export const PushSubscriptionSchema = v.object({
  endpoint: v.pipe(v.string(), v.url()),
  keys: v.object({
    p256dh: v.pipe(v.string(), v.minLength(1)),
    auth: v.pipe(v.string(), v.minLength(1)),
  }),
})

export const NotificationReadSchema = v.object({
  ids: v.optional(v.array(v.pipe(v.string(), v.minLength(1))), []),
  all: v.optional(v.boolean(), false),
})

export type PresetFilters = FeedFilters
