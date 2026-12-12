import { safeFeedFilters } from '@patchyard/shared'
import type { AppBindings } from '../app-env'
import { CACHE_TTL, writeCache } from './cache'
import { loadAdvisories, loadFeed, loadHealth } from './public-reads'

/**
 * Refreshes the public cache that anonymous visitors are allowed to read.
 * Runs on the hourly cron alongside one ingestion job.
 */
export async function warmPublicCache(env: AppBindings): Promise<void> {
  if (!env.KV) return

  const filters = safeFeedFilters(new URLSearchParams())
  const [feed, advisories, health] = await Promise.all([
    loadFeed(env.DB, filters, 0),
    loadAdvisories(env.DB, undefined, 50, 0),
    loadHealth(env.DB),
  ])

  await Promise.all([
    writeCache(env.KV, 'feed:', CACHE_TTL.feed, feed),
    writeCache(env.KV, 'advisories:all:50:0', CACHE_TTL.advisories, advisories),
    writeCache(env.KV, 'status:health:counts', CACHE_TTL.health, health),
  ])
}
