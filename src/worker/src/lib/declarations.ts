import type { DeclaredHelp } from '@patchyard/shared'
import { recomputeRepoComplexity, upsertItem } from './store'

export async function applyDeclaration(
  db: D1Database,
  repo: { id: string; owner: string; name: string },
  declaration: DeclaredHelp
): Promise<void> {
  const now = new Date().toISOString()
  await db
    .prepare(
      `UPDATE repos SET declared_json = ?, engagement = ?, external_prs = ?,
       min_contributor_tier = ?, verified = 1, fetched_at = ? WHERE id = ?`
    )
    .bind(
      JSON.stringify(declaration),
      declaration.engagement,
      declaration.external_prs ? 1 : 0,
      declaration.min_contributor_tier,
      now,
      repo.id
    )
    .run()

  for (const need of declaration.needs) {
    await upsertItem(db, {
      id: `declared:${repo.id}:${need}`,
      repoId: repo.id,
      kind: 'declared-need',
      source: `.github/security-help.yml#${need}`,
      provenance: 'declared',
      state: 'open',
      tier: declaration.min_contributor_tier,
      labels: declaration.needs,
      title: need.replace(/-/g, ' '),
      url: `https://github.com/${repo.owner}/${repo.name}`,
      detail: declaration.setup_under_5_min
        ? 'Maintainer reports setup takes under 5 minutes.'
        : null,
    })
  }

  const placeholders = declaration.needs.map(() => '?').join(', ')
  await db
    .prepare(
      `UPDATE items SET state = 'closed', updated_at = ?
       WHERE repo_id = ? AND kind = 'declared-need' AND id NOT IN (${placeholders || 'NULL'})`
    )
    .bind(now, repo.id, ...declaration.needs.map((need) => `declared:${repo.id}:${need}`))
    .run()
  await recomputeRepoComplexity(db, repo.id)
}
