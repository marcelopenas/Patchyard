---
icon: lucide/shield-check
---

# Security

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues, pull requests, or discussions.**

Use [private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) on this repository (Security → Advisories → Report a vulnerability). This creates a private channel with the maintainers.

Please include:

- A description of the vulnerability and its potential impact
- Steps to reproduce or a proof of concept
- Affected components and versions, if known

## What to expect

- Acknowledgement within 7 days, with an assessment and a timeline for remediation.
- Progress updates while a fix is worked on.
- Credit in the advisory, unless you prefer to remain anonymous.

## Scope and disclosure

- This policy covers the Patchyard codebase in this repository. Vulnerabilities in the open-source projects that Patchyard links to should be reported to **those projects**, not here.
- Do not publicly disclose until a fix has been released and users have had a reasonable opportunity to update; disclosure timing is coordinated with you.
- Supported version: `main`.

## How the repo hardens itself

| Mechanism | Where | What it does |
| --- | --- | --- |
| CodeQL | `.github/workflows/security.yml` (`codeql` job) | JavaScript/TypeScript analysis on every push/PR + weekly |
| Dependency review | `security.yml` (`dependency-review` job) | Blocks PRs that add vulnerable dependencies |
| License check | `security.yml` (`license-check` job) | Production dependencies must be AGPL-compatible |
| CSRF guard | Worker (`x-patchyard-request: 1` header on mutations) | Blocks cross-site form posts against the API |
| Auth | Better Auth: email/password + GitHub OAuth; sessions signed with `SESSION_SECRET` | Passwords hashed by Better Auth; provider tokens stay server-side and never reach the client |
| Metadata-only ingestion | Worker ingest jobs | Patchyard stores links, labels, severity and repo signals — never vulnerability details or report contents |

See [Secrets](../deployment/secrets.md) for how runtime secrets are managed, and [Contributing](contributing.md) for the DCO and review requirements that keep the supply chain auditable.
