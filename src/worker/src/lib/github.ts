const GITHUB_API = 'https://api.github.com'
const USER_AGENT = 'patchyard/0.1 (+https://patchyard.marcelopenas.workers.dev)'
const RATE_LIMIT_BUFFER = 5
// workerd requires fetch to be called with globalThis as receiver; a bare
// `fetch` reference detaches it and throws "Illegal invocation".
const defaultFetch: typeof fetch = (input, init) => fetch(input, init)

export interface GitHubRepo {
  id: number
  name: string
  full_name: string
  owner: { login: string }
  description: string | null
  language: string | null
  stargazers_count: number
  forks_count: number
  watchers_count: number
  size: number
  license: string | null
  html_url: string
  default_branch: string
  pushed_at: string | null
  archived: boolean
  topics: string[]
}

export interface GitHubIssue {
  number: number
  title: string
  url: string
  state: string
  createdAt: string
  updatedAt: string
  closedAt: string | null
  comments: number
  labels: string[]
  author: string | null
  owner: string
  name: string
}

export interface GitHubSearchResponse<T> {
  total_count: number
  incomplete_results: boolean
  items: T[]
}

export interface GitHubAdvisory {
  ghsa_id: string
  cve_id: string | null
  summary: string
  severity: string
  html_url: string
  published_at: string
  updated_at: string
}

export interface GitHubAdvisoryPage {
  advisories: GitHubAdvisory[]
  endCursor: string | null
}

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
    this.name = 'GitHubError'
  }
}

export interface GraphQLHealth {
  repository: {
    stargazerCount: number
    forkCount: number
    watchers: { totalCount: number }
    diskUsage: number | null
    licenseInfo: { spdxId: string | null; name: string } | null
    pushedAt: string | null
    isArchived: boolean
    primaryLanguage: { name: string } | null
    security: { oid: string } | null
    contributing: { oid: string } | null
    workflows: { entries: Array<{ name: string }> } | null
    releases: { nodes: Array<{ publishedAt: string }> }
    pullRequests: {
      nodes: Array<{
        createdAt: string
        mergedAt: string | null
        author: { login: string } | null
        reviews: { nodes: Array<{ createdAt: string }> }
      }>
    }
    defaultBranchRef: {
      target: {
        history: { nodes: Array<{ author: { user: { login: string } | null } | null }> }
      } | null
    } | null
  } | null
}

interface GraphQLRepoResponse {
  repository: {
    databaseId: number
    name: string
    nameWithOwner: string
    description: string | null
    primaryLanguage: { name: string } | null
    stargazerCount: number
    forkCount: number
    watchers: { totalCount: number }
    diskUsage: number | null
    licenseInfo: { spdxId: string | null; name: string } | null
    url: string
    pushedAt: string | null
    isArchived: boolean
    defaultBranchRef: { name: string } | null
    repositoryTopics: { nodes: Array<{ topic: { name: string } }> }
    object: { text?: string } | null
  } | null
}

interface GraphQLSearchResponse {
  search: {
    issueCount: number
    nodes: Array<{
      number: number
      title: string
      url: string
      state: string
      createdAt: string
      updatedAt: string
      closedAt: string | null
      comments: { totalCount: number }
      labels: { nodes: Array<{ name: string }> }
      author: { login: string } | null
      repository: { nameWithOwner: string }
    }>
  }
}

interface GraphQLAdvisoryResponse {
  securityAdvisories: {
    pageInfo: { hasNextPage: boolean; endCursor: string | null }
    nodes: Array<{
      ghsaId: string
      identifiers: Array<{ type: string; value: string }>
      summary: string
      severity: string
      permalink: string
      publishedAt: string
      updatedAt: string
    }>
  }
}

const HEALTH_QUERY = `
query RepoHealth($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    stargazerCount
    forkCount
    watchers { totalCount }
    diskUsage
    licenseInfo { spdxId name }
    pushedAt
    isArchived
    primaryLanguage { name }
    security: object(expression: "HEAD:SECURITY.md") { ... on Blob { oid } }
    contributing: object(expression: "HEAD:CONTRIBUTING.md") { ... on Blob { oid } }
    workflows: object(expression: "HEAD:.github/workflows") { ... on Tree { entries { name } } }
    releases(last: 1, orderBy: { field: CREATED_AT, direction: DESC }) {
      nodes { publishedAt }
    }
    pullRequests(last: 50, states: [MERGED, CLOSED], orderBy: { field: UPDATED_AT, direction: DESC }) {
      nodes {
        createdAt
        mergedAt
        author { login }
        reviews(first: 1) { nodes { createdAt } }
      }
    }
    defaultBranchRef {
      target {
        ... on Commit {
          history(first: 100) { nodes { author { user { login } } } }
        }
      }
    }
  }
}`

const REPO_QUERY = `
query Repo($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    databaseId
    name
    nameWithOwner
    description
    primaryLanguage { name }
    stargazerCount
    forkCount
    watchers { totalCount }
    diskUsage
    licenseInfo { spdxId name }
    url
    pushedAt
    isArchived
    defaultBranchRef { name }
    repositoryTopics(first: 20) { nodes { topic { name } } }
  }
}`

const FILE_QUERY = `
query File($owner: String!, $name: String!, $expression: String!) {
  repository(owner: $owner, name: $name) {
    object(expression: $expression) {
      ... on Blob { text }
    }
  }
}`

const SEARCH_QUERY = `
query SearchIssues($query: String!, $first: Int!) {
  search(query: $query, type: ISSUE, first: $first) {
    issueCount
    nodes {
      ... on Issue {
        number
        title
        url
        state
        createdAt
        updatedAt
        closedAt
        comments { totalCount }
        labels(first: 20) { nodes { name } }
        author { login }
        repository { nameWithOwner }
      }
    }
  }
}`

const ADVISORY_QUERY = `
query Advisories($first: Int!, $after: String) {
  securityAdvisories(first: $first, after: $after, orderBy: { field: PUBLISHED_AT, direction: DESC }) {
    pageInfo { hasNextPage endCursor }
    nodes {
      ghsaId
      identifiers { type value }
      summary
      severity
      permalink
      publishedAt
      updatedAt
    }
  }
}`

interface GitHubRateSnapshot {
  remaining: number
  resetAt: number
}

export function normalizeLicense(
  license: { spdxId?: string | null; name?: string | null } | null | undefined
): string | null {
  if (!license) return null
  if (license.spdxId && license.spdxId !== 'NOASSERTION') return license.spdxId
  return license.name?.trim() || null
}

export class GitHubClient {
  constructor(
    private readonly token: string | undefined,
    private readonly options: { fetcher?: typeof fetch; kv?: KVNamespace } = {}
  ) {}

  private async requireToken(): Promise<string> {
    if (!this.token) {
      throw new GitHubError(
        'GITHUB_API_TOKEN is required: Patchyard uses the GraphQL API, which has no anonymous access',
        401
      )
    }
    return this.token
  }

  private async rateLimitKey(resource: 'graphql' | 'search' | 'core'): Promise<string> {
    return `github:ratelimit:${resource}`
  }

  private async assertBudget(resource: 'graphql' | 'search' | 'core'): Promise<void> {
    const kv = this.options.kv
    if (!kv) return
    const snapshot = await kv.get<GitHubRateSnapshot>(await this.rateLimitKey(resource), 'json')
    if (!snapshot) return
    const now = Math.floor(Date.now() / 1000)
    if (snapshot.remaining > RATE_LIMIT_BUFFER || snapshot.resetAt <= now) return
    throw new GitHubError(
      `GitHub ${resource} rate limit is nearly exhausted (${snapshot.remaining} left, resets at ${new Date(
        snapshot.resetAt * 1000
      ).toISOString()})`,
      429
    )
  }

  private async recordBudget(response: Response): Promise<void> {
    const kv = this.options.kv
    if (!kv) return
    const remaining = Number(response.headers.get('x-ratelimit-remaining'))
    const reset = Number(response.headers.get('x-ratelimit-reset'))
    if (!Number.isFinite(remaining) || !Number.isFinite(reset)) return
    const resource = response.headers.get('x-ratelimit-resource')
    if (resource !== 'graphql' && resource !== 'search' && resource !== 'core') return
    const now = Math.floor(Date.now() / 1000)
    await kv.put(await this.rateLimitKey(resource), JSON.stringify({ remaining, resetAt: reset }), {
      expirationTtl: Math.max(60, reset - now + 60),
    })
  }

  async graphql<T>(
    query: string,
    variables: Record<string, unknown>,
    resource: 'graphql' | 'search' = 'graphql'
  ): Promise<T> {
    const token = await this.requireToken()
    await this.assertBudget(resource)
    const fetcher = this.options.fetcher ?? defaultFetch
    const response = await fetcher(`${GITHUB_API}/graphql`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({ query, variables }),
    })
    await this.recordBudget(response)

    if (!response.ok) {
      const body = await response.text()
      throw new GitHubError(
        `GitHub GraphQL failed (${response.status}): ${body.slice(0, 200)}`,
        response.status
      )
    }
    const result = (await response.json()) as {
      data?: T
      errors?: Array<{ message: string; type?: string }>
    }
    if (result.errors?.length) {
      const message = result.errors.map((error) => error.message).join('; ')
      const limited = result.errors.some((error) => error.type === 'RATE_LIMITED')
      throw new GitHubError(message, limited ? 429 : 502)
    }
    if (!result.data) throw new GitHubError('GitHub GraphQL returned no data', 502)
    return result.data
  }

  private async repository(
    owner: string,
    name: string,
    query: string,
    extra: Record<string, unknown> = {}
  ): Promise<NonNullable<GraphQLRepoResponse['repository']>> {
    const data = await this.graphql<GraphQLRepoResponse>(query, { owner, name, ...extra })
    if (!data.repository) throw new GitHubError(`Repository ${owner}/${name} not found`, 404)
    return data.repository
  }

  async getRepo(owner: string, name: string): Promise<GitHubRepo> {
    const repo = await this.repository(owner, name, REPO_QUERY)
    return {
      id: repo.databaseId,
      name: repo.name,
      full_name: repo.nameWithOwner,
      owner: { login: repo.nameWithOwner.split('/')[0] ?? owner },
      description: repo.description,
      language: repo.primaryLanguage?.name ?? null,
      stargazers_count: repo.stargazerCount,
      forks_count: repo.forkCount,
      watchers_count: repo.watchers.totalCount,
      size: repo.diskUsage ?? 0,
      license: normalizeLicense(repo.licenseInfo),
      html_url: repo.url,
      default_branch: repo.defaultBranchRef?.name ?? 'main',
      pushed_at: repo.pushedAt,
      archived: repo.isArchived,
      topics: repo.repositoryTopics.nodes.map((node) => node.topic.name),
    }
  }

  async getRepoHealth(owner: string, name: string): Promise<GraphQLHealth> {
    return this.graphql<GraphQLHealth>(HEALTH_QUERY, { owner, name })
  }

  async getContributorCount(owner: string, name: string): Promise<number> {
    const token = await this.requireToken()
    await this.assertBudget('core')
    const fetcher = this.options.fetcher ?? defaultFetch
    const response = await fetcher(
      `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contributors?per_page=1&anon=1`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': USER_AGENT,
        },
      }
    )
    await this.recordBudget(response)
    if (response.status === 204 || response.status === 404) return 0
    if (!response.ok) {
      throw new GitHubError(
        `GitHub contributors failed (${response.status}): ${(await response.text()).slice(0, 200)}`,
        response.status
      )
    }
    const link = response.headers.get('link')
    const lastPage = link?.match(/[?&]page=(\d+)>;\s*rel="last"/)
    if (lastPage?.[1]) return Number(lastPage[1])
    const body = (await response.json()) as unknown
    return Array.isArray(body) ? body.length : 0
  }

  async getFile(owner: string, name: string, path: string): Promise<string | null> {
    try {
      const repo = await this.repository(owner, name, FILE_QUERY, {
        expression: `HEAD:${path}`,
      })
      return repo.object?.text ?? null
    } catch (error) {
      if (error instanceof GitHubError && error.status === 404) return null
      throw error
    }
  }

  async searchIssues(query: string, first = 30): Promise<GitHubSearchResponse<GitHubIssue>> {
    const data = await this.graphql<GraphQLSearchResponse>(SEARCH_QUERY, { query, first }, 'search')
    return {
      total_count: data.search.issueCount,
      incomplete_results: false,
      items: data.search.nodes.map((issue) => {
        const [owner = 'unknown', name = 'unknown'] = issue.repository.nameWithOwner.split('/')
        return {
          number: issue.number,
          title: issue.title,
          url: issue.url,
          state: issue.state.toLowerCase(),
          createdAt: issue.createdAt,
          updatedAt: issue.updatedAt,
          closedAt: issue.closedAt,
          comments: issue.comments.totalCount,
          labels: issue.labels.nodes.map((label) => label.name),
          author: issue.author?.login ?? null,
          owner,
          name,
        }
      }),
    }
  }

  async listAdvisories(after: string | null = null, first = 50): Promise<GitHubAdvisoryPage> {
    const data = await this.graphql<GraphQLAdvisoryResponse>(ADVISORY_QUERY, { first, after })
    const advisories = data.securityAdvisories.nodes.map((advisory) => ({
      ghsa_id: advisory.ghsaId,
      cve_id: advisory.identifiers.find((identifier) => identifier.type === 'CVE')?.value ?? null,
      summary: advisory.summary,
      severity: advisory.severity.toLowerCase(),
      html_url: advisory.permalink,
      published_at: advisory.publishedAt,
      updated_at: advisory.updatedAt,
    }))
    return {
      advisories,
      endCursor: data.securityAdvisories.pageInfo.hasNextPage
        ? data.securityAdvisories.pageInfo.endCursor
        : null,
    }
  }
}
