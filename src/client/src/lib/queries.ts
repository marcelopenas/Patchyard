import type { FeedFilters } from '@patchyard/shared'
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api } from '../api'

export function useAuthConfig() {
  return useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: 5 * 60_000 })
}

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: api.me, staleTime: 30_000 })
}

export function useFeed(filters: FeedFilters) {
  return useInfiniteQuery({
    queryKey: ['feed', filters],
    queryFn: ({ pageParam }) => api.feed(filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.cursor,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })
}

export function useRepo(owner: string, name: string) {
  return useQuery({
    queryKey: ['repo', owner, name],
    queryFn: () => api.repo(owner, name),
    staleTime: 120_000,
  })
}

export function useAdvisories(severity?: string) {
  return useInfiniteQuery({
    queryKey: ['advisories', severity ?? 'all'],
    queryFn: ({ pageParam }) => api.advisories(pageParam, severity),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.cursor,
    staleTime: 120_000,
  })
}

export function usePresets(enabled = true) {
  return useQuery({ queryKey: ['presets'], queryFn: api.presets, enabled })
}

export function useWatchlists(enabled = true) {
  return useQuery({ queryKey: ['watchlists'], queryFn: api.watchlists, enabled })
}

export function useLeads(enabled = true) {
  return useQuery({ queryKey: ['leads'], queryFn: api.leads, enabled })
}

export function useClaims(enabled = true) {
  return useQuery({ queryKey: ['claims'], queryFn: api.claims, enabled })
}

export function useNotifications(enabled = true) {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: api.notifications,
    enabled,
    refetchInterval: 60_000,
  })
}

export function useSettings(enabled = true) {
  return useQuery({ queryKey: ['settings'], queryFn: api.settings, enabled })
}
