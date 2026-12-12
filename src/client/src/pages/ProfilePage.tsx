import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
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
        <div className="panel flex flex-col gap-3" aria-hidden="true">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    )
  }

  if (profile.isError || !profile.data) {
    return (
      <div className="empty-state">
        <h2>Profile not found</h2>
        <p>Public profiles are opt-in.</p>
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
          <p className="page-subtitle">Member since {formatDate(user.createdAt)}</p>
        </div>
      </header>

      <section className="panel">
        <h2>About</h2>
        <p className="empty-copy">
          Patchyard aggregates public security work. It does not track contributions, assign account
          tiers or verify merged pull requests.
        </p>
      </section>
    </div>
  )
}
