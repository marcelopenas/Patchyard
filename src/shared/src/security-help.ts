// Maintainer declaration file schema (spec §5.5).
// The ingestion job parses .github/security-help.yml from the default branch
// and validates it against this schema. Keep in sync with docs/schema.md when
// the security-help spec is published.

import * as v from 'valibot'

const githubLogin = () =>
  v.pipe(
    v.string(),
    v.regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/, 'Invalid GitHub login')
  )

const kebabNeed = () =>
  v.pipe(
    v.string(),
    v.regex(/^[a-z0-9][a-z0-9-]*$/, 'Needs must be kebab-case (e.g. fix-dependabot-backlog)')
  )

export const SecurityHelpFileSchema = v.object({
  version: v.literal(1),
  maintainers: v.pipe(v.array(githubLogin()), v.minLength(1)),
  needs: v.pipe(v.array(kebabNeed()), v.minLength(1)),
  engagement: v.picklist(['public-pr', 'private-advisory']),
  security_policy: v.optional(v.string(), 'SECURITY.md'),
  external_prs: v.boolean(),
  min_contributor_tier: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(2)),
  issues: v.optional(v.array(v.pipe(v.number(), v.integer(), v.minValue(1)))),
  setup_under_5_min: v.boolean(),
})

export type SecurityHelpFile = v.InferOutput<typeof SecurityHelpFileSchema>

export function parseSecurityHelpFile(input: unknown) {
  return v.safeParse(SecurityHelpFileSchema, input)
}
