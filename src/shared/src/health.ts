import type { HealthState } from './domain'

export const ACTIVE_COMMIT_DAYS = 30
export const DORMANT_COMMIT_DAYS = 180
export const ACTIVE_RESPONSE_DAYS = 14

const DAY_MS = 24 * 60 * 60 * 1000

export function daysBetween(from: string | Date, to: string | Date = new Date()): number {
  const start = new Date(from).getTime()
  const end = new Date(to).getTime()
  return Math.max(0, (end - start) / DAY_MS)
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}

export function busFactor(commitsByAuthor: number[]): number | null {
  const total = commitsByAuthor.reduce((sum, count) => sum + count, 0)
  if (total === 0) return null

  let covered = 0
  let authors = 0
  for (const count of [...commitsByAuthor].sort((a, b) => b - a)) {
    covered += count
    authors += 1
    if (covered >= total / 2) return authors
  }
  return authors
}

export function externalPrMergeRate(merged: number, closed: number): number | null {
  if (closed <= 0) return null
  return Math.round((merged / closed) * 100) / 100
}

export function deriveHealthState(
  input: {
    lastCommitAt: string | null
    medianResponseDays: number | null
  },
  now: Date = new Date()
): HealthState {
  if (!input.lastCommitAt) return 'dormant'

  const commitAge = daysBetween(input.lastCommitAt, now)
  if (commitAge >= DORMANT_COMMIT_DAYS) return 'dormant'

  const responsive =
    input.medianResponseDays !== null && input.medianResponseDays <= ACTIVE_RESPONSE_DAYS
  return commitAge <= ACTIVE_COMMIT_DAYS && responsive ? 'active' : 'slow'
}

export function healthStateLabel(state: HealthState): string {
  switch (state) {
    case 'active':
      return 'Active'
    case 'slow':
      return 'Slow'
    case 'dormant':
      return 'Dormant'
  }
}

export function healthStateDescription(state: HealthState): string {
  switch (state) {
    case 'active':
      return `Commit within ${ACTIVE_COMMIT_DAYS} days and median first response within ${ACTIVE_RESPONSE_DAYS} days.`
    case 'slow':
      return `Commits or responses are slower than Active (${ACTIVE_COMMIT_DAYS}-day commit / ${ACTIVE_RESPONSE_DAYS}-day response thresholds).`
    case 'dormant':
      return `No commit in ${DORMANT_COMMIT_DAYS} days.`
  }
}
