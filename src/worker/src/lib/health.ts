import { busFactor, externalPrMergeRate, median, type RepoHealth } from '@patchyard/shared'
import type { GraphQLHealth } from './github'

function daysBetween(start: string, end: string): number {
  return Math.max(0, (new Date(end).getTime() - new Date(start).getTime()) / 86_400_000)
}

export function computeHealth(
  data: GraphQLHealth,
  owner: string,
  openSecurityItems: number,
  now: Date = new Date()
): {
  health: RepoHealth
  repo: { stars: number; language: string | null; pushedAt: string | null; archived: boolean }
} {
  const repository = data.repository
  if (!repository) {
    throw new Error('Repository not found in GraphQL response')
  }

  const externalPrs = repository.pullRequests.nodes.filter(
    (pr) => pr.author?.login && pr.author.login.toLowerCase() !== owner.toLowerCase()
  )
  const merged = externalPrs.filter((pr) => pr.mergedAt).length
  const responseDays = externalPrs
    .map((pr) => pr.reviews.nodes[0]?.createdAt)
    .filter((value): value is string => Boolean(value))
    .map((reviewedAt, index) => {
      const pr = externalPrs[index]
      return daysBetween(pr.createdAt, reviewedAt)
    })

  const commitCounts = new Map<string, number>()
  for (const commit of repository.defaultBranchRef?.target?.history.nodes ?? []) {
    const login = commit.author?.user?.login
    if (login) commitCounts.set(login, (commitCounts.get(login) ?? 0) + 1)
  }

  return {
    repo: {
      stars: repository.stargazerCount,
      language: repository.primaryLanguage?.name ?? null,
      pushedAt: repository.pushedAt,
      archived: repository.isArchived,
    },
    health: {
      medianResponseDays: median(responseDays),
      externalPrMergeRate: externalPrMergeRate(merged, externalPrs.length),
      externalPrsOpened: externalPrs.length,
      externalPrsMerged: merged,
      busFactor: busFactor([...commitCounts.values()]),
      lastCommitAt: repository.pushedAt,
      lastReleaseAt: repository.releases.nodes[0]?.publishedAt ?? null,
      openSecurityItems,
      hasSecurityPolicy: Boolean(repository.security),
      hasContributing: Boolean(repository.contributing),
      hasCi: (repository.workflows?.entries.length ?? 0) > 0,
      computedAt: now.toISOString(),
    },
  }
}
