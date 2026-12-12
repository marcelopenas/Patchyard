import { describe, expect, it } from 'vitest'
import { parseSecurityHelpFile } from './security-help'

const validMinimal = {
  version: 1,
  maintainers: ['alice'],
  needs: ['audit-auth-flow'],
  engagement: 'public-pr',
  external_prs: true,
  min_contributor_tier: 0,
  setup_under_5_min: true,
} as const

const validFull = {
  version: 1,
  maintainers: ['alice', 'bob'],
  needs: ['audit-auth-flow', 'fix-dependabot-backlog', 'add-sast-ci', 'threat-model'],
  engagement: 'private-advisory',
  security_policy: 'SECURITY.md',
  external_prs: false,
  min_contributor_tier: 2,
  issues: [123, 140],
  setup_under_5_min: false,
} as const

describe('parseSecurityHelpFile', () => {
  it('accepts the minimal valid file', () => {
    const result = parseSecurityHelpFile(validMinimal)
    expect(result.success).toBe(true)
  })

  it('accepts the full spec example with defaults applied', () => {
    const result = parseSecurityHelpFile(validFull)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.output.security_policy).toBe('SECURITY.md')
      expect(result.output.issues).toEqual([123, 140])
    }
  })

  it('applies security_policy default when omitted', () => {
    const result = parseSecurityHelpFile(validMinimal)
    expect(result.success).toBe(true)
    if (result.success) expect(result.output.security_policy).toBe('SECURITY.md')
  })

  it('rejects an unknown engagement mode', () => {
    expect(parseSecurityHelpFile({ ...validMinimal, engagement: 'issues-only' }).success).toBe(
      false
    )
  })

  it('rejects empty maintainers', () => {
    expect(parseSecurityHelpFile({ ...validMinimal, maintainers: [] }).success).toBe(false)
  })

  it('rejects non-kebab needs', () => {
    expect(parseSecurityHelpFile({ ...validMinimal, needs: ['Fix Dependabot'] }).success).toBe(
      false
    )
  })

  it('rejects tier outside 0-2', () => {
    expect(parseSecurityHelpFile({ ...validMinimal, min_contributor_tier: 3 }).success).toBe(false)
    expect(parseSecurityHelpFile({ ...validMinimal, min_contributor_tier: -1 }).success).toBe(false)
    expect(parseSecurityHelpFile({ ...validMinimal, min_contributor_tier: 1.5 }).success).toBe(
      false
    )
  })

  it('rejects issues with invalid numbers', () => {
    expect(parseSecurityHelpFile({ ...validMinimal, issues: [0] }).success).toBe(false)
    expect(parseSecurityHelpFile({ ...validMinimal, issues: [1.5] }).success).toBe(false)
  })

  it('rejects malformed maintainer logins', () => {
    expect(parseSecurityHelpFile({ ...validMinimal, maintainers: ['alice--bob'] }).success).toBe(
      false
    )
    expect(parseSecurityHelpFile({ ...validMinimal, maintainers: ['-alice'] }).success).toBe(false)
  })

  it('rejects version other than 1', () => {
    expect(parseSecurityHelpFile({ ...validMinimal, version: 2 }).success).toBe(false)
  })
})
