export const COMPLEXITY_MIN = 1
export const COMPLEXITY_MAX = 5
export const POPULARITY_MIN = 0
export const POPULARITY_MAX = 100
export const STAR_FILTER_MAX = 100_000

export const COMMON_LICENSES = [
  'MIT',
  'Apache-2.0',
  'GPL-3.0',
  'GPL-2.0',
  'BSD-3-Clause',
  'BSD-2-Clause',
  'MPL-2.0',
  'ISC',
  'AGPL-3.0',
  'LGPL-3.0',
  'Unlicense',
  'CC0-1.0',
] as const

export interface ComplexityInput {
  repoSizeKb?: number | null
  itemTier?: number | null
  comments?: number | null
  labels?: string[]
  kind?: string | null
}

/**
 * Estimates work complexity on a 1–5 scale from repository size, the item's
 * difficulty hint, discussion volume and "good first issue" labels.
 */
export function computeComplexity(input: ComplexityInput): number {
  let score = 1
  const sizeKb = Math.max(0, input.repoSizeKb ?? 0)
  if (sizeKb >= 500_000) score += 1.5
  else if (sizeKb >= 50_000) score += 1
  else if (sizeKb >= 5_000) score += 0.5

  score += Math.min(2, Math.max(0, input.itemTier ?? 0))

  const comments = Math.max(0, input.comments ?? 0)
  if (comments >= 25) score += 1
  else if (comments >= 8) score += 0.5

  const labels = (input.labels ?? []).map((label) => label.toLowerCase())
  if (labels.some((label) => label.includes('good first issue'))) score -= 1

  return Math.min(COMPLEXITY_MAX, Math.max(COMPLEXITY_MIN, Math.round(score)))
}

export interface PopularityInput {
  stars?: number | null
  forks?: number | null
  watchers?: number | null
  contributors?: number | null
}

function logScore(value: number | null | undefined, max: number): number {
  const safe = Math.max(0, value ?? 0)
  return (Math.log10(1 + safe) / Math.log10(1 + max)) * 100
}

/**
 * Aggregated 0–100 popularity score. Log scaling keeps large repositories from
 * flattening the distribution while giving contributors meaningful weight.
 */
export function computePopularity(input: PopularityInput): number {
  const score =
    0.45 * logScore(input.stars, 100_000) +
    0.25 * logScore(input.contributors, 2_000) +
    0.15 * logScore(input.forks, 20_000) +
    0.15 * logScore(input.watchers, 10_000)
  return Math.min(POPULARITY_MAX, Math.max(POPULARITY_MIN, Math.round(score)))
}
