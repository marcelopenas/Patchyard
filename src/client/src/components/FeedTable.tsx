import type { FeedItem } from '@patchyard/shared'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useRef } from 'react'
import {
  formatAge,
  formatNumber,
  healthLabel,
  healthTitle,
  kindLabel,
  provenanceLabel,
} from '../lib/format'

const COLUMNS = 9
const ROW_HEIGHT = 64
const INITIAL_ROWS = 20

interface Props {
  items: FeedItem[]
  selectedId?: string | null
  onSelect?: (item: FeedItem, index: number) => void
  onOpen: (item: FeedItem) => void
  emptyTitle?: string
  emptyBody?: string
}

export function FeedTable({
  items,
  selectedId,
  onSelect,
  onOpen,
  emptyTitle = 'No matching items',
  emptyBody = 'Try removing a filter. New items appear after the next ingestion run, not from live GitHub calls.',
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    getItemKey: (index) => items[index]?.id ?? index,
    initialRect: { width: 1200, height: 720 },
  })

  const selectedIndex = selectedId ? items.findIndex((item) => item.id === selectedId) : -1

  useEffect(() => {
    const scroller = scrollRef.current
    if (selectedIndex < 0 || !scroller || scroller.clientHeight === 0) return
    virtualizer.scrollToIndex(selectedIndex, { align: 'auto' })
  }, [selectedIndex, virtualizer])

  if (items.length === 0) {
    return (
      <div className="empty-state">
        <h2>{emptyTitle}</h2>
        <p>{emptyBody}</p>
      </div>
    )
  }

  const virtualRows = virtualizer.getVirtualItems()
  // Before the scroll container is measured (first paint, SSR, jsdom) render a
  // fixed slice so the table is never blank.
  const rows =
    virtualRows.length > 0
      ? virtualRows.map((row) => ({ index: row.index, key: row.key }))
      : items.slice(0, INITIAL_ROWS).map((item, index) => ({ index, key: item.id }))
  const paddingTop = virtualRows.length > 0 ? (virtualRows[0]?.start ?? 0) : 0
  const paddingBottom =
    virtualRows.length > 0
      ? Math.max(0, virtualizer.getTotalSize() - (virtualRows[virtualRows.length - 1]?.end ?? 0))
      : 0

  return (
    <div className="table-wrap" ref={scrollRef}>
      <table className="feed-table" aria-label="Open security work" aria-rowcount={items.length}>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Language</th>
            <th scope="col" className="cell-num">
              Stars
            </th>
            <th scope="col" className="cell-num">
              Popularity
            </th>
            <th scope="col" className="cell-num">
              Complexity
            </th>
            <th scope="col">License</th>
            <th scope="col">Health</th>
            <th scope="col">Source</th>
            <th scope="col" className="cell-num">
              Freshness
            </th>
          </tr>
        </thead>
        <tbody>
          {paddingTop > 0 ? (
            <tr aria-hidden="true">
              <td
                aria-hidden="true"
                colSpan={COLUMNS}
                style={{ height: paddingTop, padding: 0, border: 0 }}
              />
            </tr>
          ) : null}
          {rows.map((row) => {
            const item = items[row.index]
            if (!item) return null
            return (
              <tr
                key={row.key}
                ref={virtualizer.measureElement}
                data-index={row.index}
                data-item-id={item.id}
                className={selectedId === item.id ? 'selected' : undefined}
                onClick={() => {
                  onSelect?.(item, row.index)
                  onOpen(item)
                }}
              >
                <td className="cell-title">
                  <button
                    type="button"
                    className="row-title"
                    onClick={(event) => {
                      event.stopPropagation()
                      onOpen(item)
                    }}
                  >
                    {item.title}
                  </button>
                  <div className="cell-sub">
                    <span className="repo-link">
                      {item.repo.owner}/{item.repo.name}
                    </span>
                    <span className={`kind kind-${item.kind}`}>{kindLabel(item.kind)}</span>
                    {item.severity ? (
                      <span className={`severity severity-${item.severity.toLowerCase()}`}>
                        {item.severity}
                      </span>
                    ) : null}
                  </div>
                </td>
                <td>{item.repo.language ?? '—'}</td>
                <td className="cell-num" title={`${item.repo.stars.toLocaleString()} stars`}>
                  {formatNumber(item.repo.stars)}
                </td>
                <td
                  className="cell-num"
                  title="Aggregated from contributors, stars, forks and watchers"
                >
                  {item.repo.popularity}
                </td>
                <td className="cell-num" title={`${item.complexity} of 5`}>
                  {item.complexity}/5
                </td>
                <td className="cell-nowrap">{item.repo.license ?? 'No license'}</td>
                <td>
                  <span
                    className={`health health-${item.repo.healthState}`}
                    title={healthTitle(item.repo.healthState)}
                  >
                    {healthLabel(item.repo.healthState)}
                  </span>
                </td>
                <td>
                  <span className={`provenance provenance-${item.provenance}`}>
                    {provenanceLabel(item.provenance)}
                  </span>
                </td>
                <td className="cell-num" title={item.firstSeen}>
                  {formatAge(item.firstSeen)}
                </td>
              </tr>
            )
          })}
          {paddingBottom > 0 ? (
            <tr aria-hidden="true">
              <td
                aria-hidden="true"
                colSpan={COLUMNS}
                style={{ height: paddingBottom, padding: 0, border: 0 }}
              />
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  )
}
