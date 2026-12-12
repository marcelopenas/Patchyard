import type { FeedItem } from '@patchyard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api'
import { FeedTable } from '../components/FeedTable'
import { ItemDrawer } from '../components/ItemDrawer'
import { PageHeaderSkeleton, StatsSkeleton, TableSkeleton } from '../components/skeletons'
import { formatAge, formatDate, formatNumber, healthLabel, healthTitle } from '../lib/format'
import { useMe, useRepo } from '../lib/queries'

export function RepoPage() {
  const { owner, name } = useParams({ from: '/repos/$owner/$name' })
  const repoQuery = useRepo(owner, name)
  const me = useMe()
  const queryClient = useQueryClient()
  const [drawerItem, setDrawerItem] = useState<FeedItem | null>(null)

  const claim = useMutation({
    mutationFn: (item: FeedItem) => api.claim(item.repo.id, item.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['repo', owner, name] })
      queryClient.invalidateQueries({ queryKey: ['feed'] })
    },
  })
  const saveLead = useMutation({
    mutationFn: (item: FeedItem) => api.saveLead(item.repo.id, item.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['leads'] }),
  })

  if (repoQuery.isLoading) {
    return (
      <div className="page" aria-busy="true">
        <PageHeaderSkeleton />
        <StatsSkeleton items={6} />
        <TableSkeleton rows={6} columns={6} />
      </div>
    )
  }

  if (repoQuery.isError || !repoQuery.data) {
    return (
      <div className="empty-state">
        <h2>Repository not indexed</h2>
        <p>
          {repoQuery.error instanceof Error
            ? repoQuery.error.message
            : 'This repository has not been ingested yet.'}
        </p>
      </div>
    )
  }

  const { repo, items } = repoQuery.data
  const health = repo.health

  return (
    <div className="page">
      <header className="repo-header">
        <div>
          <h1>{repo.fullName}</h1>
          <p className="page-subtitle">{repo.description ?? 'No description.'}</p>
          <div className="repo-badges">
            <span
              className={`health health-${repo.healthState}`}
              title={healthTitle(repo.healthState)}
            >
              {healthLabel(repo.healthState)}
            </span>
            {repo.language ? <span className="badge">{repo.language}</span> : null}
            <span className="badge">{formatNumber(repo.stars)} stars</span>
            {repo.archived ? <span className="badge badge-warn">Archived</span> : null}
            {repo.engagement === 'public-pr' ? (
              <span className="badge badge-ok">Public PRs welcome</span>
            ) : repo.engagement === 'private-advisory' ? (
              <span className="badge badge-warn">Private advisory only</span>
            ) : null}
          </div>
        </div>
        <a className="button" href={repo.htmlUrl} target="_blank" rel="noreferrer">
          Open on GitHub <ExternalLink size={14} aria-hidden />
        </a>
      </header>

      <dl className="stats-grid" aria-label="Repository health">
        <div>
          <dt>Median first response</dt>
          <dd>
            {health?.medianResponseDays === null || !health ? '—' : `${health.medianResponseDays}d`}
          </dd>
        </div>
        <div>
          <dt>External PR merge rate</dt>
          <dd>
            {health?.externalPrMergeRate === null || !health
              ? '—'
              : `${Math.round(health.externalPrMergeRate * 100)}%`}
          </dd>
        </div>
        <div>
          <dt>Bus factor</dt>
          <dd>{health?.busFactor ?? '—'}</dd>
        </div>
        <div>
          <dt>Last commit</dt>
          <dd>{formatAge(health?.lastCommitAt ?? repo.pushedAt)}</dd>
        </div>
        <div>
          <dt>Last release</dt>
          <dd>{formatAge(health?.lastReleaseAt)}</dd>
        </div>
        <div>
          <dt>Open security items</dt>
          <dd>{health?.openSecurityItems ?? 0}</dd>
        </div>
        <div>
          <dt>SECURITY.md</dt>
          <dd>{health?.hasSecurityPolicy ? 'Yes' : 'No'}</dd>
        </div>
        <div>
          <dt>CONTRIBUTING.md</dt>
          <dd>{health?.hasContributing ? 'Yes' : 'No'}</dd>
        </div>
        <div>
          <dt>CI workflows</dt>
          <dd>{health?.hasCi ? 'Yes' : 'No'}</dd>
        </div>
        <div>
          <dt>Health refreshed</dt>
          <dd>{formatDate(health?.computedAt ?? repo.fetchedAt)}</dd>
        </div>
      </dl>

      {repo.declared ? (
        <section className="panel">
          <h2>Maintainer declaration</h2>
          <dl className="declared-grid">
            <div>
              <dt>Needs</dt>
              <dd>{repo.declared.needs.join(', ')}</dd>
            </div>
            <div>
              <dt>Engagement</dt>
              <dd>{repo.declared.engagement}</dd>
            </div>
            <div>
              <dt>Security policy</dt>
              <dd>{repo.declared.security_policy ?? 'SECURITY.md'}</dd>
            </div>
            <div>
              <dt>External PRs</dt>
              <dd>{repo.declared.external_prs ? 'Accepted' : 'Not accepted'}</dd>
            </div>
            <div>
              <dt>Suggested level</dt>
              <dd>L{repo.declared.min_contributor_tier}</dd>
            </div>
            <div>
              <dt>Setup under 5 min</dt>
              <dd>{repo.declared.setup_under_5_min ? 'Yes' : 'No'}</dd>
            </div>
          </dl>
        </section>
      ) : null}

      <section className="panel">
        <h2>Open work</h2>
        <FeedTable
          items={items}
          onOpen={(item) => setDrawerItem(item)}
          emptyTitle="No open work indexed"
          emptyBody="The next ingestion run may add issues, advisories or declared needs."
        />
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
