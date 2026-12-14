import { describe, expect, it, vi } from 'vitest'
import { GitHubClient, GitHubError } from './github'

function json(data: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/json', ...headers },
  })
}

describe('GitHubClient', () => {
  it('requires a token for GraphQL', async () => {
    const client = new GitHubClient(undefined)
    await expect(client.getRepo('acme', 'auth')).rejects.toMatchObject({ status: 401 })
  })

  it('maps repository metadata from GraphQL', async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      json({
        data: {
          repository: {
            databaseId: 42,
            name: 'auth',
            nameWithOwner: 'acme/auth',
            description: 'Auth library',
            primaryLanguage: { name: 'Rust' },
            stargazerCount: 1200,
            forkCount: 60,
            watchers: { totalCount: 100 },
            diskUsage: 25_000,
            licenseInfo: { spdxId: 'MIT', name: 'MIT License' },
            url: 'https://github.com/acme/auth',
            pushedAt: '2026-01-01T00:00:00Z',
            isArchived: false,
            defaultBranchRef: { name: 'trunk' },
            repositoryTopics: { nodes: [{ topic: { name: 'security' } }] },
          },
        },
      })
    )
    const repo = await new GitHubClient('token', { fetcher: fetcher as typeof fetch }).getRepo(
      'acme',
      'auth'
    )
    expect(repo).toMatchObject({
      id: 42,
      full_name: 'acme/auth',
      language: 'Rust',
      stargazers_count: 1200,
      forks_count: 60,
      watchers_count: 100,
      size: 25_000,
      license: 'MIT',
      default_branch: 'trunk',
      topics: ['security'],
    })
    const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
    expect(body.query).toContain('repository(owner: $owner, name: $name)')
  })

  it('maps GraphQL search results to the ingestion shape', async () => {
    const fetcher = vi.fn(async () =>
      json({
        data: {
          search: {
            issueCount: 1,
            nodes: [
              {
                number: 7,
                title: 'Fix token leak',
                url: 'https://github.com/acme/auth/issues/7',
                state: 'OPEN',
                createdAt: '2026-01-01T00:00:00Z',
                updatedAt: '2026-01-02T00:00:00Z',
                closedAt: null,
                comments: { totalCount: 3 },
                labels: { nodes: [{ name: 'security' }] },
                author: { login: 'alice' },
                repository: { nameWithOwner: 'acme/auth' },
              },
            ],
          },
        },
      })
    )
    const result = await new GitHubClient('token', {
      fetcher: fetcher as typeof fetch,
    }).searchIssues('is:issue is:open label:security', 30)
    expect(result.total_count).toBe(1)
    expect(result.items[0]).toMatchObject({
      number: 7,
      owner: 'acme',
      name: 'auth',
      state: 'open',
      comments: 3,
      labels: ['security'],
      author: 'alice',
    })
  })

  it('maps advisory identifiers and cursor', async () => {
    const fetcher = vi.fn(async () =>
      json({
        data: {
          securityAdvisories: {
            pageInfo: { hasNextPage: true, endCursor: 'abc' },
            nodes: [
              {
                ghsaId: 'GHSA-1234',
                identifiers: [
                  { type: 'GHSA', value: 'GHSA-1234' },
                  { type: 'CVE', value: 'CVE-2026-0001' },
                ],
                summary: 'Bad things',
                severity: 'HIGH',
                permalink: 'https://github.com/advisories/GHSA-1234',
                publishedAt: '2026-01-01T00:00:00Z',
                updatedAt: '2026-01-02T00:00:00Z',
              },
            ],
          },
        },
      })
    )
    const page = await new GitHubClient('token', {
      fetcher: fetcher as typeof fetch,
    }).listAdvisories(null, 50)
    expect(page.advisories[0]).toMatchObject({
      ghsa_id: 'GHSA-1234',
      cve_id: 'CVE-2026-0001',
      severity: 'high',
    })
    expect(page.endCursor).toBe('abc')
  })

  it('reads the contributor count from the REST Link header', async () => {
    const fetcher = vi.fn(async () =>
      json([{ id: 1 }], {
        link: '<https://api.github.com/repositories/1/contributors?per_page=1&anon=1&page=2>; rel="next", <https://api.github.com/repositories/1/contributors?per_page=1&anon=1&page=87>; rel="last"',
      })
    )
    const count = await new GitHubClient('token', {
      fetcher: fetcher as typeof fetch,
    }).getContributorCount('acme', 'auth')
    expect(count).toBe(87)
  })

  it('stops before spending an exhausted GraphQL budget', async () => {
    const kv = {
      get: async () => ({ remaining: 1, resetAt: Math.floor(Date.now() / 1000) + 3600 }),
      put: async () => undefined,
    } as unknown as KVNamespace
    const fetcher = vi.fn()
    const client = new GitHubClient('token', { fetcher: fetcher as typeof fetch, kv })
    await expect(client.getRepo('acme', 'auth')).rejects.toBeInstanceOf(GitHubError)
    expect(fetcher).not.toHaveBeenCalled()
  })
})
