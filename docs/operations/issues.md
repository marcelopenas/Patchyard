---
icon: lucide/bug
---

# Issues

How to report problems and route work. **Do not file security vulnerabilities as public issues** — use [Security reporting](security.md).

## Templates

| File | Purpose |
| --- | --- |
| `.github/ISSUE_TEMPLATE/bug_report.yml` | Bug report template (only tracked template today) |
| `.github/pull_request_template.md` | PR template shown by GitHub |
| `.github/CODEOWNERS` | Review routing: security-sensitive paths, client and docs owners |

## Filing a good bug report

The template walks through: what you expected vs. what happened, minimal steps to reproduce or a URL (filters are in the URL, so paste it when relevant), and environment (browser, OS, whether you were signed in). Security vulnerabilities must not be reported here — see [Security reporting](security.md).

## Triage labels

- `good-first-issue` — small, well-scoped, safe for new contributors
- `help-wanted` — maintainer time is the constraint; external help welcome
- `hardening` — security-relevant but not a vulnerability in this repo (e.g. dependency hygiene, CSP tightening)

## Review routing

CODEOWNERS decides who must review, and the PR template requires a DCO sign-off (`git commit -s`) and review from a CODEOWNERS team member:

- `@org/security-owners` — `src/worker/`, `src/shared/`, `migrations/`, `.github/`, `SECURITY.md`, `CODEOWNERS`, `LICENSE`
- `@org/client-owners` — `src/client/`
- `@org/maintainers` — everything else, including `docs/`

PRs cannot merge without the required review and a green `ci` check.
