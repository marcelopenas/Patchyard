import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import { logger } from 'hono/logger'
import { secureHeaders } from 'hono/secure-headers'
import { trimTrailingSlash } from 'hono/trailing-slash'
import { api } from './api'
import type { AppBindings, AppEnv } from './app-env'
import { runIngestion } from './lib/ingest'
import { warmPublicCache } from './lib/warm-cache'

export const app = new Hono<AppEnv>()

app.use('*', logger())
app.use(
  '*',
  cors({
    origin: (origin) => {
      if (!origin) return undefined
      const allowed = [
        'https://patchyard.marcelopenas.workers.dev',
        'http://localhost:5173',
        'http://localhost:3000',
        'http://localhost:8787',
      ]
      return allowed.includes(origin) ? origin : undefined
    },
    credentials: true,
    allowHeaders: ['Content-Type', 'Authorization', 'X-Patchyard-Request', 'X-Patchyard-Version'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  })
)
app.use('*', secureHeaders())
app.use('*', trimTrailingSlash())

app.get('/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() })
})

app.route('/api', api)

app.get('*', (c) => {
  if (c.req.path === '/api' || c.req.path.startsWith('/api/')) return c.notFound()
  const acceptsHtml = (c.req.header('accept') ?? '').includes('text/html')
  if (!acceptsHtml) return c.notFound()
  return c.env.ASSETS.fetch(c.req.raw)
})

app.notFound((c) => c.json({ error: 'Not Found' }, 404))

app.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ error: error.message }, error.status)
  }
  console.error(error)
  return c.json({ error: 'Internal Server Error' }, 500)
})

export default {
  fetch: app.fetch,
  scheduled: (controller: ScheduledController, env: AppBindings, ctx: ExecutionContext) => {
    ctx.waitUntil(
      warmPublicCache(env).catch((error) => {
        console.error('Public cache warm failed', error)
      })
    )
    ctx.waitUntil(
      runIngestion(env).catch((error) => {
        console.error('Scheduled ingestion failed', error)
      })
    )
    console.log('Scheduled job dispatched', controller.cron)
  },
}
