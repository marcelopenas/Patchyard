interface __BaseEnv_Env {
  ASSETS: Fetcher
  KV?: KVNamespace
  DB?: D1Database
}
declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import('./src/index')
  }
  interface ProductionEnv {
    DB?: D1Database
    ASSETS: Fetcher
  }
  interface PreviewEnv {
    DB?: D1Database
    ASSETS: Fetcher
  }
  interface Env extends __BaseEnv_Env {}
}
interface Env extends __BaseEnv_Env {}
