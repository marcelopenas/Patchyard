#!/usr/bin/env bun
// Local development bootstrap and verification for Patchyard.
//
//   bun scripts/dev.mjs                install, migrate the local D1, then run the Vite dev server
//   bun scripts/dev.mjs --check        install, migrate, then run lint/format/typecheck/test/build
//   bun scripts/dev.mjs --skip-install skip the bun install step
//   bun scripts/dev.mjs --help         show this help

import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const bun = process.platform === 'win32' ? 'bun.exe' : 'bun'

const args = process.argv.slice(2)
const flags = new Set(args)

if (flags.has('--help') || flags.has('-h')) {
  console.log(`Usage: bun scripts/dev.mjs [--check] [--skip-install]

  (no flags)     bun install, install git hooks, apply local D1 migrations, then start
                 the Vite dev server (http://localhost:5173) with the Worker inside it
  --check        bun install, apply local D1 migrations, then run the CI-equivalent
                 verification suite: oxlint, oxfmt, typecheck, test, build
  --skip-install skip bun install
`)
  process.exit(0)
}

const unknown = args.filter((arg) => arg !== '--check' && arg !== '--skip-install')
if (unknown.length > 0) {
  console.error(`Unknown flag(s): ${unknown.join(' ')}. Run with --help to see supported flags.`)
  process.exit(2)
}

const [bunMajor = 0, bunMinor = 0] = (process.versions.bun ?? '0.0').split('.').map(Number)
if (bunMajor < 1 || (bunMajor === 1 && bunMinor < 4)) {
  console.error(
    `Bun >= 1.4 is required (found ${process.versions.bun ?? 'none'}). Install it from https://bun.sh`
  )
  process.exit(1)
}

function run(step, command, commandArgs) {
  console.log(`\n==> ${step}`)
  const result = spawnSync(command, commandArgs, { cwd: repoRoot, stdio: 'inherit' })
  if (result.error) {
    console.error(`${step}: failed to start (${result.error.message})`)
    process.exit(1)
  }
  if (result.status !== 0) {
    console.error(`${step}: exited with code ${result.status}`)
    process.exit(result.status ?? 1)
  }
}

if (!flags.has('--skip-install')) {
  run('install', bun, ['install'])
}

run('hooks', bun, ['run', 'hooks:install'])
run('local D1 migrations', bun, ['run', 'db:migrate:local'])

if (flags.has('--check')) {
  run('lint', bun, ['run', 'lint'])
  run('format', bun, ['run', 'format:check'])
  run('typecheck', bun, ['run', 'typecheck'])
  run('test', bun, ['run', 'test'])
  run('build', bun, ['run', 'build'])
  console.log('\nAll local checks passed.')
  process.exit(0)
}

console.log('\nStarting Patchyard locally:\n  app  http://localhost:5173\n')
run('dev server', bun, ['run', 'dev:client'])
