import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '../api'
import { formatDate } from '../lib/format'

export function ProfilePage() {
  const { login } = useParams({ from: '/u/$login' })
  const profile = useQuery({
    queryKey: ['profile', login],
    queryFn: () => api.profile(login),
  })

  if (profile.isLoading) {
    return (
      <div className="page profile-page" aria-busy="true">
        <div className="profile-header">
          <Skeleton className="size-16 rounded-full" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>
        <div className="stats-grid" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index}>
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="mt-3 h-6 w-1/3" />
            </div>
          ))}
        </div>
        <div className="panel flex flex-col gap-3" aria-hidden="true">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </div>
    )
  }

  if (profile.isError || !profile.data) {
    return (
      <div className="empty-state">
        <h2>Profile not found</h2>
        <p>Public profiles are opt-in and exist only for users who signed in with GitHub.</p>
      </div>
    )
  }

  const user = profile.data.user
  return (
    <div className="page profile-page">
      <header className="profile-header">
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt="" width={64} height={64} className="avatar-large" />
        ) : null}
        <div>
          <h1>{user.login}</h1>
          <p className="page-subtitle">
            Member since {formatDate(user.createdAt)}. Tier {user.tier}
          </p>
        </div>
      </header>

      <dl className="stats-grid">
        <div>
          <dt>Verified security contributions</dt>
          <dd>{user.verifiedContributions}</dd>
        </div>
        <div>
          <dt>Merged pull requests</dt>
          <dd>{user.mergedPrs}</dd>
        </div>
        <div>
          <dt>Top languages</dt>
          <dd>{user.topLanguages.join(', ') || '—'}</dd>
        </div>
      </dl>

      <section className="panel">
        <h2>Security-relevant repositories</h2>
        {user.securityRepos.length === 0 ? (
          <p className="empty-copy">
            No verified security contributions yet. Recognition comes from merged work only, not
            claims.
          </p>
        ) : (
          <ul className="item-list">
            {user.securityRepos.map((repo) => (
              <li key={repo.fullName}>
                <div>
                  <strong>{repo.fullName}</strong>
                  <div className="cell-sub">
                    {repo.verifiedContributions} verified contribution
                    {repo.verifiedContributions === 1 ? '' : 's'}
                  </div>
                </div>
                <a className="button" href={repo.htmlUrl} target="_blank" rel="noreferrer">
                  GitHub <ExternalLink size={13} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
