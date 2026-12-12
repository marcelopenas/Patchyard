import type { FeedItem, SessionUser } from '@patchyard/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { api, loginUrl } from '../api'
import {
  claimTemplate,
  formatAge,
  formatDate,
  formatNumber,
  healthLabel,
  healthTitle,
  kindLabel,
  provenanceLabel,
} from '../lib/format'
import { usePresets, useWatchlists } from '../lib/queries'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'

interface Props {
  item: FeedItem
  user: SessionUser | null
  onClose: () => void
  onClaim: () => void
  onSave: () => void
  claimPending: boolean
  claimError: string | null
  savePending: boolean
  saveError: string | null
}

export function ItemDrawer({
  item,
  user,
  onClose,
  onClaim,
  onSave,
  claimPending,
  claimError,
  savePending,
  saveError,
}: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const queryClient = useQueryClient()
  const watchlists = useWatchlists(Boolean(user))
  const presets = usePresets(Boolean(user))
  const [watchlistId, setWatchlistId] = useState('')
  const [presetId, setPresetId] = useState('')
  const [watchlistStatus, setWatchlistStatus] = useState<string | null>(null)
  const [checked, setChecked] = useState([false, false, false])
  const [copied, setCopied] = useState(false)
  const addToWatchlist = useMutation({
    mutationFn: () => api.addWatchlistItem(watchlistId, item.repo.id, presetId),
    onSuccess: () => {
      setWatchlistStatus('Added to watchlist.')
      queryClient.invalidateQueries({ queryKey: ['watchlists'] })
    },
    onError: (error: Error) => setWatchlistStatus(error.message),
  })

  const kindLabelText = kindLabel(item.kind)
  const provenanceLabelText = provenanceLabel(item.provenance)
  const eyebrow = kindLabelText.toLowerCase().includes(provenanceLabelText.toLowerCase())
    ? kindLabelText
    : `${kindLabelText}, ${provenanceLabelText.toLowerCase()}`
  const health = item.repo.health
  const declaration = item.repo.declared
  const securityPolicy = declaration?.security_policy ?? 'SECURITY.md'
  const engagement = item.repo.engagement
  const template = claimTemplate(item.title, item.repo.fullName)
  const allChecked = checked.every(Boolean)
  const claimable = user && item.state === 'open'

  async function copyTemplate() {
    try {
      await navigator.clipboard.writeText(template)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Sheet open onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent side="right" showCloseButton={false} className="drawer">
        <SheetDescription className="sr-only">
          Security item details and claim checklist.
        </SheetDescription>
        <div className="drawer-header">
          <div>
            <div className="drawer-eyebrow">{eyebrow}</div>
            <SheetTitle>{item.title}</SheetTitle>
            <div className="drawer-repo">
              <a href={item.repo.htmlUrl} target="_blank" rel="noreferrer">
                {item.repo.fullName} <ExternalLink size={12} aria-hidden />
              </a>
              <span
                className={`health health-${item.repo.healthState}`}
                title={healthTitle(item.repo.healthState)}
              >
                {healthLabel(item.repo.healthState)}
              </span>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <div className="drawer-body">
          <dl className="meta-grid">
            <div>
              <dt>Language</dt>
              <dd>{item.repo.language ?? '—'}</dd>
            </div>
            <div>
              <dt>Stars</dt>
              <dd>{formatNumber(item.repo.stars)}</dd>
            </div>
            <div>
              <dt>Suggested level</dt>
              <dd>L{Math.max(item.tier, item.repo.minContributorTier)}</dd>
            </div>
            <div>
              <dt>Opened</dt>
              <dd>{formatDate(item.createdAt)}</dd>
            </div>
            <div>
              <dt>First seen</dt>
              <dd>{formatAge(item.firstSeen)}</dd>
            </div>
            <div>
              <dt>Comments</dt>
              <dd>{item.comments}</dd>
            </div>
          </dl>

          <section className="drawer-section">
            <h3>Engagement</h3>
            {engagement === 'private-advisory' ? (
              <p>
                <span className="badge badge-warn">Private advisory only</span> Follow the project
                security policy at{' '}
                <a
                  href={`${item.repo.htmlUrl}/blob/HEAD/${securityPolicy}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {securityPolicy}
                </a>
                . Do not open a public PR with vulnerability details.
              </p>
            ) : engagement === 'public-pr' ? (
              <p>
                <span className="badge badge-ok">Public PRs welcome</span> Read{' '}
                <a
                  href={`${item.repo.htmlUrl}/blob/HEAD/CONTRIBUTING.md`}
                  target="_blank"
                  rel="noreferrer"
                >
                  CONTRIBUTING.md
                </a>{' '}
                before opening a PR.
              </p>
            ) : (
              <p className="muted">
                No declared engagement rule. Check the repository before contributing.
              </p>
            )}
            {declaration?.maintainers?.length ? (
              <p className="muted">Maintainers: {declaration.maintainers.join(', ')}</p>
            ) : null}
          </section>

          <section className="drawer-section">
            <h3>Repository health</h3>
            {health ? (
              <dl className="health-grid">
                <div>
                  <dt>Median first response</dt>
                  <dd>
                    {health.medianResponseDays === null ? '—' : `${health.medianResponseDays}d`}
                  </dd>
                </div>
                <div>
                  <dt>External PR merge rate</dt>
                  <dd>
                    {health.externalPrMergeRate === null
                      ? '—'
                      : `${Math.round(health.externalPrMergeRate * 100)}%`}
                  </dd>
                </div>
                <div>
                  <dt>Bus factor</dt>
                  <dd>{health.busFactor ?? '—'}</dd>
                </div>
                <div>
                  <dt>Last commit</dt>
                  <dd>{formatAge(health.lastCommitAt)}</dd>
                </div>
                <div>
                  <dt>Last release</dt>
                  <dd>{formatAge(health.lastReleaseAt)}</dd>
                </div>
                <div>
                  <dt>Open security items</dt>
                  <dd>{health.openSecurityItems}</dd>
                </div>
              </dl>
            ) : (
              <p className="muted">Health has not been refreshed yet.</p>
            )}
          </section>

          <section className="drawer-section">
            <h3>Claim checklist</h3>
            <ul className="checklist">
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={checked[0]}
                    onChange={(event) =>
                      setChecked((current) => [event.target.checked, current[1], current[2]])
                    }
                  />
                  I read the engagement rule and linked SECURITY.md / CONTRIBUTING.md.
                </label>
              </li>
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={checked[1]}
                    onChange={(event) =>
                      setChecked((current) => [current[0], event.target.checked, current[2]])
                    }
                  />
                  I will not include vulnerability details in public comments or PRs.
                </label>
              </li>
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked={checked[2]}
                    onChange={(event) =>
                      setChecked((current) => [current[0], current[1], event.target.checked])
                    }
                  />
                  I understand claims expire after 14 days without a linked PR.
                </label>
              </li>
            </ul>
            <pre className="claim-template">{template}</pre>
            <div className="action-row">
              <Button variant="outline" onClick={copyTemplate}>
                {copied ? 'Copied' : 'Copy template'}
              </Button>
              {user ? (
                <Button
                  onClick={onClaim}
                  disabled={!claimable || !allChecked || claimPending}
                  title={!claimable ? 'Only open items can be claimed' : undefined}
                >
                  {claimPending
                    ? 'Claiming…'
                    : item.state === 'open'
                      ? 'Claim'
                      : `Item is ${item.state}`}
                </Button>
              ) : (
                <Button asChild>
                  <a href={loginUrl()}>Sign in to claim</a>
                </Button>
              )}
              <Button variant="outline" onClick={onSave} disabled={!user || savePending}>
                {savePending ? 'Saving…' : 'Save lead'}
              </Button>
            </div>
            {claimError ? <p className="form-error">{claimError}</p> : null}
            {saveError ? <p className="form-error">{saveError}</p> : null}
          </section>

          {user &&
          watchlists.data &&
          watchlists.data.watchlists.length > 0 &&
          presets.data?.presets.length ? (
            <section className="drawer-section">
              <h3>Add to watchlist</h3>
              <div className="action-row">
                <select
                  value={watchlistId}
                  onChange={(event) => setWatchlistId(event.target.value)}
                >
                  <option value="">Select watchlist</option>
                  {watchlists.data.watchlists.map((watchlist) => (
                    <option key={watchlist.id} value={watchlist.id}>
                      {watchlist.name}
                    </option>
                  ))}
                </select>
                <select value={presetId} onChange={(event) => setPresetId(event.target.value)}>
                  <option value="">Select preset</option>
                  {presets.data.presets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
                <Button
                  variant="outline"
                  disabled={!watchlistId || !presetId || addToWatchlist.isPending}
                  onClick={() => addToWatchlist.mutate()}
                >
                  Add
                </Button>
              </div>
              {watchlistStatus ? <p className="muted">{watchlistStatus}</p> : null}
            </section>
          ) : null}

          <section className="drawer-section">
            <h3>Links</h3>
            <ul className="link-list">
              {item.url ? (
                <li>
                  <a href={item.url} target="_blank" rel="noreferrer">
                    Open source item <ExternalLink size={12} aria-hidden />
                  </a>
                </li>
              ) : null}
              <li>
                <a href={item.repo.htmlUrl} target="_blank" rel="noreferrer">
                  Repository <ExternalLink size={12} aria-hidden />
                </a>
              </li>
              <li>
                <a
                  href={`${item.repo.htmlUrl}/blob/HEAD/${securityPolicy}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Security policy <ExternalLink size={12} aria-hidden />
                </a>
              </li>
              {item.linkedGHSA ? (
                <li>
                  <a
                    href={`https://github.com/advisories/${item.linkedGHSA}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {item.linkedGHSA} <ExternalLink size={12} aria-hidden />
                  </a>
                </li>
              ) : null}
              {item.linkedCVE ? (
                <li>
                  <a
                    href={`https://nvd.nist.gov/vuln/detail/${item.linkedCVE}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {item.linkedCVE} <ExternalLink size={12} aria-hidden />
                  </a>
                </li>
              ) : null}
            </ul>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  )
}
