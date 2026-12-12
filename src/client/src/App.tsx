import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { RouterProvider } from '@tanstack/react-router'
import { useMemo } from 'react'
import { type createAppRouter, router as defaultRouter } from './router'
import './styles.css'

type AppRouter = ReturnType<typeof createAppRouter>

export default function App({ router = defaultRouter }: { router?: AppRouter }) {
  const { queryClient, persister } = useMemo(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          retry: 1,
          staleTime: 30_000,
          gcTime: 10 * 60_000,
          refetchOnWindowFocus: false,
        },
      },
    })
    const storage = createSyncStoragePersister({
      storage: typeof window === 'undefined' ? undefined : window.localStorage,
      key: 'patchyard-query-cache',
    })
    return { queryClient: client, persister: storage }
  }, [])

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 24 * 60 * 60_000,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) => {
            const scope = String(query.queryKey[0] ?? '')
            const privateScopes = [
              'me',
              'presets',
              'watchlists',
              'leads',
              'claims',
              'notifications',
              'settings',
            ]
            return query.state.status === 'success' && !privateScopes.includes(scope)
          },
        },
      }}
    >
      <RouterProvider router={router} />
    </PersistQueryClientProvider>
  )
}
