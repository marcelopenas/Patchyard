import { ExternalLink } from 'lucide-react'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { ApiError, loginUrl } from '../api'
import { TableSkeleton } from '../components/skeletons'
import { formatDate, severityClass } from '../lib/format'
import { useAdvisories } from '../lib/queries'

export function AdvisoriesPage() {
  const [severity, setSeverity] = useState('')
  const [isPending, startTransition] = useTransition()
  const advisories = useAdvisories(severity || undefined)
  const items = advisories.data?.pages.flatMap((page) => page.advisories) ?? []
  const unauthorized = advisories.error instanceof ApiError && advisories.error.status === 401

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Advisories</h1>
          <p className="page-subtitle">
            Published advisories synced from the GitHub Advisory Database. Only metadata is stored;
            vulnerability details stay on GitHub.
          </p>
        </div>
        <label className="field inline-field">
          <span>Severity</span>
          <select
            value={severity}
            onChange={(event) => startTransition(() => setSeverity(event.currentTarget.value))}
          >
            <option value="">All</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
      </header>

      {advisories.isError ? (
        <div className="empty-state">
          <h2>
            {unauthorized ? 'Sign in to explore live advisories' : 'Could not load advisories'}
          </h2>
          <p>
            {unauthorized
              ? 'Cached advisories are available for the default view. Sign in to filter and query live data.'
              : (advisories.error.message ?? 'The request failed. Try again in a moment.')}
          </p>
          <div className="action-row">
            {unauthorized ? (
              <Button asChild>
                <a href={loginUrl()}>Sign in</a>
              </Button>
            ) : (
              <Button variant="outline" onClick={() => advisories.refetch()}>
                Retry
              </Button>
            )}
          </div>
        </div>
      ) : advisories.isLoading ? (
        <TableSkeleton rows={10} columns={5} />
      ) : items.length === 0 ? (
        <div className="empty-state">
          <h2>No advisories indexed</h2>
          <p>
            The hourly advisory sync fills this list from the GitHub Advisory Database. A fresh
            deployment can take a few hours to populate.
          </p>
        </div>
      ) : (
        <div
          className={
            isPending ? 'table-wrap opacity-60 transition-opacity' : 'table-wrap transition-opacity'
          }
          aria-busy={isPending || advisories.isFetching}
        >
          <table className="feed-table" aria-label="Security advisories">
            <thead>
              <tr>
                <th scope="col">Advisory</th>
                <th scope="col">Severity</th>
                <th scope="col">CVE</th>
                <th scope="col">Published</th>
                <th scope="col">Repository</th>
              </tr>
            </thead>
            <tbody>
              {items.map((advisory) => (
                <tr key={advisory.id}>
                  <td className="cell-title">
                    <a
                      href={advisory.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="row-title"
                    >
                      {advisory.summary} <ExternalLink size={11} aria-hidden />
                    </a>
                    <div className="cell-sub">{advisory.ghsaId}</div>
                  </td>
                  <td>
                    <span className={severityClass(advisory.severity)}>{advisory.severity}</span>
                  </td>
                  <td>{advisory.cveId ?? '—'}</td>
                  <td>{formatDate(advisory.publishedAt)}</td>
                  <td>{advisory.repo?.fullName ?? 'Unmapped'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {advisories.hasNextPage ? (
        <div className="load-more">
          <button
            type="button"
            className="button"
            onClick={() => advisories.fetchNextPage()}
            disabled={advisories.isFetchingNextPage}
          >
            {advisories.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
