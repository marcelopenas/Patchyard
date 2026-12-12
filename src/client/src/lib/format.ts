import type { HealthState, ItemKind, Provenance } from '@patchyard/shared'
import { healthStateDescription, healthStateLabel } from '@patchyard/shared'

export function formatAge(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const seconds = Math.max(0, (Date.now() - date.getTime()) / 1000)
  const units: Array<[number, string]> = [
    [60, 's'],
    [60, 'm'],
    [24, 'h'],
    [30, 'd'],
    [12, 'mo'],
    [Number.POSITIVE_INFINITY, 'y'],
  ]
  let amount = seconds
  for (const [size, label] of units) {
    if (amount < size) return `${Math.floor(amount)}${label} ago`
    amount /= size
  }
  return `${Math.floor(amount)}y ago`
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(
    value
  )
}

export function healthLabel(state: HealthState): string {
  return healthStateLabel(state)
}

export function healthTitle(state: HealthState): string {
  return healthStateDescription(state)
}

export function kindLabel(kind: ItemKind): string {
  switch (kind) {
    case 'declared-need':
      return 'Declared need'
    case 'github-issue':
      return 'Issue'
    case 'advisory':
      return 'Advisory'
    case 'dependabot-backlog':
      return 'Dependabot'
    case 'detection-rule':
      return 'Detection rule'
  }
}

export function provenanceLabel(provenance: Provenance): string {
  switch (provenance) {
    case 'declared':
      return 'Declared'
    case 'detected':
      return 'Detected'
  }
}

export function severityClass(severity: string | null): string {
  switch (severity?.toLowerCase()) {
    case 'critical':
    case 'high':
      return 'severity severity-high'
    case 'medium':
      return 'severity severity-medium'
    default:
      return 'severity'
  }
}

export function claimTemplate(itemTitle: string, repoFullName: string): string {
  return `Hi ${repoFullName} maintainers,

I would like to work on "${itemTitle}". My plan is to reproduce the issue, add a regression test, and open a focused pull request that explains the impact and the change.

AI assistance: none used / used for <describe>. I reviewed and tested all generated code.

Thanks!`
}
