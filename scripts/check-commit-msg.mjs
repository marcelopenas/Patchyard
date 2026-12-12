#!/usr/bin/env bun
// Validate Conventional Commits (see AGENTS.md §12).
//
//   bun scripts/check-commit-msg.mjs .git/COMMIT_EDITMSG

import { readFileSync } from 'node:fs'

const TYPES = [
  'feat',
  'fix',
  'chore',
  'refactor',
  'docs',
  'test',
  'ci',
  'build',
  'perf',
  'style',
  'revert',
]

const PATTERN = new RegExp(`^(?:${TYPES.join('|')})(?:\\([\\w./-]+\\))?!?: .+`)

const file = process.argv[2]
if (!file) {
  console.error('Usage: bun scripts/check-commit-msg.mjs <commit-message-file>')
  process.exit(2)
}

const message = readFileSync(file, 'utf8')
  .split('\n')
  .find((line) => line.trim() !== '' && !line.startsWith('#'))

if (!message) {
  console.error('Commit message is empty.')
  process.exit(1)
}

if (
  /^(Merge|Revert) /.test(message) ||
  message.startsWith('fixup!') ||
  message.startsWith('squash!')
) {
  process.exit(0)
}

if (!PATTERN.test(message)) {
  console.error(
    [
      `Invalid commit message: "${message}"`,
      '',
      'Use Conventional Commits, lowercase type, imperative subject:',
      '  feat(client): add virtualized feed rows',
      '  fix: keep deep links on the SPA fallback',
      '',
      `Allowed types: ${TYPES.join(', ')}`,
    ].join('\n')
  )
  process.exit(1)
}
