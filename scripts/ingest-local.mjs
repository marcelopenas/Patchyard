#!/usr/bin/env bun
// Trigger every ingestion job once against the local Vite dev server.
// The scheduled handler rotates through one job per invocation, so filling a
// fresh local D1 takes one call per job. Requires `bun run dev` (or `dev:local`)
// to be running on http://localhost:5173.

const BASE = process.env.WORKER_URL ?? 'http://localhost:5173'
const DELAY_MS = 4000

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const health = async () => {
  const response = await fetch(`${BASE}/api/health`)
  return response.ok ? response.json() : null
}

const before = await health().catch(() => null)
if (!before) {
  console.error(
    `Could not reach ${BASE} — start the dev server first (bun run dev or bun run dev:local).`
  )
  process.exit(1)
}

console.log('Triggering ingestion jobs (one per call)…')
for (let i = 0; i < 5; i++) {
  const response = await fetch(`${BASE}/cdn-cgi/local/scheduled`)
  console.log(`run ${i + 1}: HTTP ${response.status}`)
  await sleep(DELAY_MS)
}

await sleep(2000)
const settled = await health()
console.log(
  `repos: ${before.repos} → ${settled?.repos ?? '?'}, items: ${before.items} → ${settled?.items ?? '?'}`
)
if ((settled?.repos ?? 0) === 0) {
  console.warn(
    'Feed still empty — check the worker logs. Anonymous GitHub access is limited to 60 REST requests/hour, and health scores need GITHUB_API_TOKEN (GraphQL).'
  )
}
