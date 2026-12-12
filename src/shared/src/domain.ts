export const ITEM_KINDS = [
  'declared-need',
  'github-issue',
  'advisory',
  'dependabot-backlog',
  'detection-rule',
] as const

export const PROVENANCES = ['declared', 'detected'] as const

export const ITEM_STATES = ['open', 'closed', 'claimed', 'merged', 'dropped'] as const

export const HEALTH_STATES = ['active', 'slow', 'dormant'] as const

export const ENGAGEMENT_MODES = ['public-pr', 'private-advisory'] as const

export type ItemKind = (typeof ITEM_KINDS)[number]
export type Provenance = (typeof PROVENANCES)[number]
export type ItemState = (typeof ITEM_STATES)[number]
export type HealthState = (typeof HEALTH_STATES)[number]
export type EngagementMode = (typeof ENGAGEMENT_MODES)[number]

export interface RepoHealth {
  medianResponseDays: number | null
  externalPrMergeRate: number | null
  externalPrsOpened: number
  externalPrsMerged: number
  busFactor: number | null
  lastCommitAt: string | null
  lastReleaseAt: string | null
  openSecurityItems: number
  hasSecurityPolicy: boolean
  hasContributing: boolean
  hasCi: boolean
  computedAt: string
}

export interface DeclaredHelp {
  version: 1
  maintainers: string[]
  needs: string[]
  engagement: EngagementMode
  security_policy?: string
  external_prs: boolean
  min_contributor_tier: number
  issues?: number[]
  setup_under_5_min: boolean
}

export interface RepoSummary {
  id: string
  owner: string
  name: string
  fullName: string
  description: string | null
  language: string | null
  stars: number
  htmlUrl: string
  topics: string[]
  archived: boolean
  externalPrs: boolean | null
  engagement: EngagementMode | null
  minContributorTier: number
  health: RepoHealth | null
  healthState: HealthState
  declared: DeclaredHelp | null
  pushedAt: string | null
  fetchedAt: string
}

export interface FeedItem {
  id: string
  repo: RepoSummary
  kind: ItemKind
  title: string
  url: string | null
  source: string
  provenance: Provenance
  state: ItemState
  tier: number
  labels: string[]
  linkedGHSA: string | null
  linkedCVE: string | null
  severity: string | null
  author: string | null
  comments: number
  detail: string | null
  firstSeen: string
  updatedAt: string
  createdAt: string | null
}

export interface FeedResponse {
  items: FeedItem[]
  total: number
  cursor: string | null
}

export interface RepoResponse {
  repo: RepoSummary
  items: FeedItem[]
}

export interface Advisory {
  id: string
  ghsaId: string
  cveId: string | null
  summary: string
  severity: string
  htmlUrl: string
  publishedAt: string
  updatedAt: string
  repo: RepoSummary | null
}

export interface AdvisoryResponse {
  advisories: Advisory[]
  total: number
  cursor: string | null
}

export interface SessionUser {
  id: string
  login: string
  email: string
  avatarUrl: string | null
  tier: number
  verifiedContributions: number
  mergedPrs: number
  topLanguages: string[]
}

export interface PublicProfile extends SessionUser {
  createdAt: string
  securityRepos: Array<{
    fullName: string
    htmlUrl: string
    verifiedContributions: number
  }>
}

export interface Preset {
  id: string
  name: string
  filters: Record<string, unknown>
  version: number
  createdAt: string
  updatedAt: string
}

export interface WatchlistItem {
  id: string
  repoId: string
  presetId: string
}

export interface Watchlist {
  id: string
  name: string
  notifyMode: 'off' | 'instant' | 'daily'
  items: WatchlistItem[]
  createdAt: string
  updatedAt: string
}

export interface Lead {
  id: string
  repo: RepoSummary
  item: FeedItem
  status: 'saved' | 'interested' | 'pr-opened' | 'merged' | 'dropped'
  prUrl: string | null
  createdAt: string
  updatedAt: string
}

export interface Claim {
  id: string
  repo: RepoSummary
  item: FeedItem
  status: 'interested' | 'pr-opened' | 'merged' | 'dropped' | 'expired'
  prUrl: string | null
  expiresAt: string
  createdAt: string
  updatedAt: string
}

export interface Notification {
  id: string
  watchlistId: string
  itemId: string
  repoId: string
  kind: string
  title: string
  body: string | null
  read: boolean
  createdAt: string
}

export interface NotificationSettings {
  inApp: boolean
  push: boolean
  email: boolean
  dailyDigest: boolean
  perUserCap: number
}

export interface IngestStatus {
  repos: number
  items: number
  openItems: number
  lastRunAt: string | null
}
