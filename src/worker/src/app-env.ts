import type { SessionUser } from '@patchyard/shared'

export interface AppBindings {
  DB: D1Database
  KV?: KVNamespace
  ASSETS: Fetcher
  APP_URL?: string
  GITHUB_CLIENT_ID?: string
  GITHUB_CLIENT_SECRET?: string
  GITHUB_API_TOKEN?: string
  SESSION_SECRET?: string
  DECLARED_REPOS?: string
}

export interface AppVariables {
  user: SessionUser | null
  sessionId: string | null
}

export type AppEnv = {
  Bindings: AppBindings
  Variables: AppVariables
}
