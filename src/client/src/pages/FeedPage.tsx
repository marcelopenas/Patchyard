import { Button } from '@/components/ui/button'
import type { FeedFilters, FeedItem } from '@patchyard/shared'
import { feedFiltersFromRecord, feedFiltersToRecord, safeFeedFilters } from '@patchyard/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import { ApiError, api, loginUrl } from '../api'
import { FeedTable } from '../components/FeedTable'
import { FilterRail } from '../components/FilterRail'
import { ItemDrawer } from '../components/ItemDrawer'
import { TableSkeleton } from '../components/skeletons'
import { formatAge } from '../lib/format'
import { useFeed, useMe } from '../lib/queries'

export function FeedPage() {
  const search = useSearch({ from: '/feed' }) as Record<string, unknown>
  const filters = useMemo(() => feedFiltersFromRecord(search), [search])
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const me = useMe()
  const feed = useFeed(filters)
  const ingest = useQuery({ queryKey: ['ingest'], queryFn: api.ingestHealth, staleTime: 60_000 })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drawerItem, setDrawerItem] = useState<FeedItem | null>(null)
  const [isPending, startTransition] = useTransition()

  const items = useMemo(() => feed.data?.pages.flatMap((page) => page.items) ?? [], [feed.data])
  const selectedIndex = items.findIndex((item) => item.id === selectedId)
  const activeItem = drawerItem ?? (selectedIndex >= 0 ? items[selectedIndex] : null)

  const updateFilters = useCallback(
    (patch: Partial<FeedFilters>) => {
      const next = safeFeedFilters(
        new URLSearchParams(
          Object.entries(feedFiltersToRecord({ ...filters, ...patch })).map(([key, value]) => [
            key,
            String(value),
          ])
        )
      )
      startTransition(() => {
        navigate({ to: '/feed', search: feedFiltersToRecord(next), replace: true })
        setSelectedId(null)
      })
    },
    [filters, navigate]
  )

  const resetFilters = useCallback(() => {
    startTransition(() => {
      navigate({ to: '/feed', search: {}, replace: true })
      setSelectedId(null)
    })
  }, [navigate])

  const savePreset = useMutation({
    mutationFn: (name: string) => api.createPreset(name, feedFiltersToRecord(filters)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['presets'] }),
  })

  const claim = useMutation({
    mutationFn: (item: FeedItem) => api.claim(item.repo.id, item.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feed'] })
      queryClient.invalidateQueries({ queryKey: ['claims'] })
    },
  })

  const saveLead = useMutation({
    mutationFn: (item: FeedItem) => api.saveLead(item.repo.id, item.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['leads'] }),
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable
      ) {
        return
      }
      if (event.key === 'j' || event.key === 'k') {
        event.preventDefault()
        const direction = event.key === 'j' ? 1 : -1
        const nextIndex = Math.min(
          items.length - 1,
          Math.max(0, (selectedIndex === -1 ? 0 : selectedIndex) + direction)
        )
        const next = items[nextIndex]
        if (next) {
          setSelectedId(next.id)
          document
            .querySelector(`[data-item-id="${next.id}"]`)
            ?.scrollIntoView({ block: 'nearest' })
        }
      }
      if (event.key === 'Enter' && selectedIndex >= 0) {
        event.preventDefault()
        setDrawerItem(items[selectedIndex])
      }
      if (event.key === 'c' && activeItem) {
        event.preventDefault()
        claim.mutate(activeItem)
      }
      if (event.key === 's' && activeItem) {
        event.preventDefault()
        saveLead.mutate(activeItem)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [items, selectedIndex, activeItem, claim, saveLead])

  const total = feed.data?.pages[0]?.total ?? 0
  const pageError = feed.error instanceof Error ? feed.error.message : null
  const feedUnauthorized = feed.error instanceof ApiError && feed.error.status === 401
  const actionError =
    claim.error instanceof Error
      ? claim.error.message
      : saveLead.error instanceof Error
        ? saveLead.error.message
        : null

  return (
    <div className="feed-layout">
      <FilterRail
        filters={filters}
        user={me.data?.user ?? null}
        onChange={updateFilters}
        onReset={resetFilters}
        onSavePreset={async (name) => {
          await savePreset.mutateAsync(name)
        }}
        savingPreset={savePreset.isPending}
      />

      <section className="feed-main" aria-label="Feed">
        <header className="page-header">
          <div>
            <h1>Security work, ranked by trust</h1>
            <p className="page-subtitle">
              {total} open item{total === 1 ? '' : 's'}. Declared needs come first, then detected
              work by language fit and freshness. Comments and stars do not affect the order.
            </p>
          </div>
          <div className="page-meta">
            <span>{ingest.data ? `${ingest.data.openItems} open in index` : 'Index loading'}</span>
            <span>
              Last ingest{' '}
              {ingest.data?.lastRunAt ? formatAge(ingest.data.lastRunAt) : 'not run yet'}
            </span>
          </div>
        </header>

        {actionError ? <div className="form-error">{actionError}</div> : null}

        {feed.isLoading || (feed.isFetching && items.length === 0) ? (
          <TableSkeleton rows={10} columns={6} />
        ) : items.length > 0 ? (
          <div
            data-feed-list
            aria-busy={isPending || feed.isFetching}
            className={isPending ? 'opacity-60 transition-opacity' : 'transition-opacity'}
          >
            <FeedTable
              items={items}
              selectedId={selectedId}
              onSelect={(item) => setSelectedId(item.id)}
              onOpen={(item) => setDrawerItem(item)}
            />
          </div>
        ) : null}

        {feedUnauthorized ? (
          <div className="empty-state secondary">
            <h2>Sign in to explore the live feed</h2>
            <p>
              Cached results are available for the default view. Sign in to filter and query live
              data, or reset the filters to use the cached feed.
            </p>
            <div className="action-row">
              <Button asChild>
                <a href={loginUrl()}>Sign in</a>
              </Button>
              <Button variant="outline" onClick={resetFilters}>
                Reset filters
              </Button>
            </div>
          </div>
        ) : feed.isError ? (
          <div className="empty-state secondary">
            <h2>Could not load the feed</h2>
            <p>{pageError ?? 'The request failed. Try again in a moment.'}</p>
            <div className="action-row">
              <Button variant="outline" onClick={() => feed.refetch()}>
                Retry
              </Button>
            </div>
          </div>
        ) : null}

        {feed.hasNextPage && !feedUnauthorized ? (
          <div className="load-more">
            <Button
              variant="outline"
              onClick={() => feed.fetchNextPage()}
              disabled={feed.isFetchingNextPage}
            >
              {feed.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          </div>
        ) : null}

        {!feed.isFetching && !feed.isError && items.length === 0 ? (
          <div className="empty-state secondary">
            <h2>Nothing indexed yet</h2>
            <p>
              The hourly ingestion job fills the feed from GitHub search, maintainer declarations
              and advisories. A fresh deployment can take a few hours to populate.
            </p>
          </div>
        ) : null}
      </section>

      {drawerItem ? (
        <ItemDrawer
          item={drawerItem}
          user={me.data?.user ?? null}
          onClose={() => setDrawerItem(null)}
          onClaim={() => claim.mutate(drawerItem)}
          onSave={() => saveLead.mutate(drawerItem)}
          claimPending={claim.isPending}
          claimError={claim.error instanceof Error ? claim.error.message : null}
          savePending={saveLead.isPending}
          saveError={saveLead.error instanceof Error ? saveLead.error.message : null}
        />
      ) : null}
    </div>
  )
}
