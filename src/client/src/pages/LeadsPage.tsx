import type { Lead } from '@patchyard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api, loginUrl } from '../api'
import { ListSkeleton } from '../components/skeletons'
import { formatAge } from '../lib/format'
import { useLeads, useMe } from '../lib/queries'

export function LeadsPage() {
  const me = useMe()
  const user = me.data?.user ?? null
  const leads = useLeads(Boolean(user))
  const queryClient = useQueryClient()

  const deleteLead = useMutation({
    mutationFn: (id: string) => api.deleteLead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['leads'] }),
  })

  if (!user) {
    return (
      <div className="empty-state">
        <h2>Sign in to save bookmarks</h2>
        <p>
          Saved items are private to your account. Browsing the feed and saving items does not claim
          an issue or track your work.
        </p>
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
          <h1>Saved items</h1>
          <p className="page-subtitle">
            Private bookmarks for issues you want to work on. Saving does not claim an issue or
            track progress; multiple people can save the same item, and assignment stays in Git.
          </p>
        </div>
      </header>

      <section className="panel">
        <h2>Bookmarks</h2>
        {leads.isLoading ? (
          <ListSkeleton rows={3} />
        ) : leads.data?.leads.length ? (
          <div className="table-wrap">
            <table className="feed-table" aria-label="Saved items">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Saved</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {leads.data.leads.map((lead: Lead) => (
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
                    <td>{formatAge(lead.savedAt)}</td>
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
            No saved items yet. Press <kbd>s</kbd> on a selected feed item or use Save bookmark in
            the drawer.
          </p>
        )}
      </section>
    </div>
  )
}
