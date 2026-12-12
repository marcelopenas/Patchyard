import type { Watchlist } from '@patchyard/shared'
import { feedFiltersFromRecord, feedFiltersToRecord } from '@patchyard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { ListSkeleton } from '../components/skeletons'
import { api } from '../api'
import { useMe, usePresets, useWatchlists } from '../lib/queries'

export function WatchlistsPage() {
  const me = useMe()
  const user = me.data?.user ?? null
  const presets = usePresets(Boolean(user))
  const watchlists = useWatchlists(Boolean(user))
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [notifyMode, setNotifyMode] = useState<Watchlist['notifyMode']>('daily')
  const [error, setError] = useState<string | null>(null)

  const createWatchlist = useMutation({
    mutationFn: () => api.createWatchlist(name.trim(), notifyMode),
    onSuccess: () => {
      setName('')
      queryClient.invalidateQueries({ queryKey: ['watchlists'] })
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  })
  const updateWatchlist = useMutation({
    mutationFn: ({ id, mode }: { id: string; mode: Watchlist['notifyMode'] }) =>
      api.updateWatchlist(id, { notifyMode: mode }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['watchlists'] }),
  })
  const deleteWatchlist = useMutation({
    mutationFn: (id: string) => api.deleteWatchlist(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['watchlists'] }),
  })
  const removeItem = useMutation({
    mutationFn: ({ watchlistId, itemId }: { watchlistId: string; itemId: string }) =>
      api.removeWatchlistItem(watchlistId, itemId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['watchlists'] }),
  })
  const deletePreset = useMutation({
    mutationFn: (id: string) => api.deletePreset(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['presets'] }),
  })

  if (!user) {
    return (
      <div className="empty-state">
        <h2>Sign in to use presets and watchlists</h2>
        <p>
          Presets store filters; watchlists match repositories and presets on each scheduled run.
        </p>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Presets and watchlists</h1>
          <p className="page-subtitle">
            Presets are versioned filter sets. Watchlists combine repositories and presets with a
            notification mode.
          </p>
        </div>
      </header>

      <section className="panel">
        <h2>Presets</h2>
        {presets.isLoading ? (
          <ListSkeleton rows={2} />
        ) : presets.data?.presets.length ? (
          <ul className="item-list">
            {presets.data.presets.map((preset) => {
              const filters = feedFiltersFromRecord(preset.filters)
              return (
                <li key={preset.id}>
                  <div>
                    <strong>{preset.name}</strong>
                    <div className="cell-sub">
                      <span>{filters.languages.join(', ') || 'Any language'}</span>
                      <span>
                        {filters.kinds.length ? filters.kinds.join(', ') : 'All item types'}
                      </span>
                      <span>{filters.health === 'all' ? 'Any health' : filters.health}</span>
                    </div>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className="button"
                      onClick={() =>
                        navigate({ to: '/feed', search: feedFiltersToRecord(filters) })
                      }
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => deletePreset.mutate(preset.id)}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="empty-copy">
            No presets yet. Set filters on the feed, then use Save preset in the filter rail.
          </p>
        )}
      </section>

      <section className="panel">
        <h2>Watchlists</h2>
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (name.trim()) createWatchlist.mutate()
          }}
        >
          <label className="field">
            <span>Name</span>
            <input
              type="text"
              value={name}
              placeholder="Rust auth repos"
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Notify</span>
            <select
              value={notifyMode}
              onChange={(event) => setNotifyMode(event.target.value as Watchlist['notifyMode'])}
            >
              <option value="off">Off</option>
              <option value="instant">Instant</option>
              <option value="daily">Daily digest</option>
            </select>
          </label>
          <button
            type="submit"
            className="button button-primary"
            disabled={!name.trim() || createWatchlist.isPending}
          >
            {createWatchlist.isPending ? 'Creating…' : 'Create watchlist'}
          </button>
        </form>
        {error ? <p className="form-error">{error}</p> : null}

        {watchlists.isLoading ? (
          <ListSkeleton rows={2} />
        ) : watchlists.data?.watchlists.length ? (
          <ul className="item-list">
            {watchlists.data.watchlists.map((watchlist) => (
              <li key={watchlist.id}>
                <div>
                  <strong>{watchlist.name}</strong>
                  <div className="cell-sub">
                    {watchlist.items.length} repo/preset pair
                    {watchlist.items.length === 1 ? '' : 's'}
                  </div>
                  {watchlist.items.length > 0 ? (
                    <ul className="sub-list">
                      {watchlist.items.map((item) => (
                        <li key={item.id}>
                          Repo {item.repoId}, preset {item.presetId}
                          <button
                            type="button"
                            className="text-button"
                            onClick={() =>
                              removeItem.mutate({ watchlistId: watchlist.id, itemId: item.id })
                            }
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="action-row">
                  <select
                    value={watchlist.notifyMode}
                    aria-label={`Notification mode for ${watchlist.name}`}
                    onChange={(event) =>
                      updateWatchlist.mutate({
                        id: watchlist.id,
                        mode: event.target.value as Watchlist['notifyMode'],
                      })
                    }
                  >
                    <option value="off">Off</option>
                    <option value="instant">Instant</option>
                    <option value="daily">Daily digest</option>
                  </select>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => deleteWatchlist.mutate(watchlist.id)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-copy">
            No watchlists yet. Create one above, then add items from the feed drawer.
          </p>
        )}
      </section>
    </div>
  )
}
