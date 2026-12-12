import { MAX_ACTIVE_CLAIMS, type Claim, type Lead } from '@patchyard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ListSkeleton } from '../components/skeletons'
import { api, loginUrl } from '../api'
import { formatAge } from '../lib/format'
import { useClaims, useLeads, useMe } from '../lib/queries'

const LEAD_STATUSES: Lead['status'][] = ['saved', 'interested', 'pr-opened', 'merged', 'dropped']
const CLAIM_STATUSES: Claim['status'][] = ['interested', 'pr-opened', 'merged', 'dropped']

export function LeadsPage() {
  const me = useMe()
  const user = me.data?.user ?? null
  const leads = useLeads(Boolean(user))
  const claims = useClaims(Boolean(user))
  const queryClient = useQueryClient()

  const updateLead = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Lead['status'] }) =>
      api.updateLead(id, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['leads'] }),
  })
  const deleteLead = useMutation({
    mutationFn: (id: string) => api.deleteLead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['leads'] }),
  })
  const updateClaim = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Claim['status'] }) =>
      api.updateClaim(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['claims'] })
      queryClient.invalidateQueries({ queryKey: ['feed'] })
    },
  })

  if (!user) {
    return (
      <div className="empty-state">
        <h2>Sign in to track leads</h2>
        <p>Leads and claims are private to your account. Browsing the feed stays account-free.</p>
        <Button asChild>
          <a href={loginUrl()}>Sign in</a>
        </Button>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Leads and claims</h1>
          <p className="page-subtitle">
            A lead is a saved opportunity. A claim records intent and expires after 14 days without
            a linked PR; active claims count toward the limit of {MAX_ACTIVE_CLAIMS}.
          </p>
        </div>
      </header>

      <section className="panel">
        <h2>Leads</h2>
        {leads.isLoading ? (
          <ListSkeleton rows={3} />
        ) : leads.data?.leads.length ? (
          <div className="table-wrap">
            <table className="feed-table" aria-label="Saved leads">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Status</th>
                  <th scope="col">PR</th>
                  <th scope="col">Updated</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {leads.data.leads.map((lead) => (
                  <tr key={lead.id}>
                    <td className="cell-title">
                      <a
                        href={lead.item.url ?? lead.repo.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="row-title"
                      >
                        {lead.item.title} <ExternalLink size={11} aria-hidden />
                      </a>
                      <div className="cell-sub">{lead.repo.fullName}</div>
                    </td>
                    <td>
                      <select
                        value={lead.status}
                        onChange={(event) =>
                          updateLead.mutate({
                            id: lead.id,
                            status: event.target.value as Lead['status'],
                          })
                        }
                      >
                        {LEAD_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{lead.prUrl ? <a href={lead.prUrl}>Open</a> : '—'}</td>
                    <td>{formatAge(lead.updatedAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => deleteLead.mutate(lead.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-copy">
            No leads yet. Press <kbd>s</kbd> on a selected feed item or use Save lead in the drawer.
          </p>
        )}
      </section>

      <section className="panel">
        <h2>Claims</h2>
        {claims.isLoading ? (
          <ListSkeleton rows={2} />
        ) : claims.data?.claims.length ? (
          <div className="table-wrap">
            <table className="feed-table" aria-label="Claims">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Status</th>
                  <th scope="col">Expires</th>
                  <th scope="col">Updated</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {claims.data.claims.map((claim) => (
                  <tr key={claim.id}>
                    <td className="cell-title">
                      <a
                        href={claim.item.url ?? claim.repo.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="row-title"
                      >
                        {claim.item.title} <ExternalLink size={11} aria-hidden />
                      </a>
                      <div className="cell-sub">{claim.repo.fullName}</div>
                    </td>
                    <td>
                      <select
                        value={claim.status}
                        onChange={(event) =>
                          updateClaim.mutate({
                            id: claim.id,
                            status: event.target.value as Claim['status'],
                          })
                        }
                      >
                        {CLAIM_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{formatAge(claim.expiresAt)}</td>
                    <td>{formatAge(claim.updatedAt)}</td>
                    <td>
                      <Link to="/feed" className="text-button">
                        Open feed
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-copy">
            No claims yet. Active claims (interested or with a PR opened and not expired) count
            toward the limit of {MAX_ACTIVE_CLAIMS}.
          </p>
        )}
      </section>
    </div>
  )
}
