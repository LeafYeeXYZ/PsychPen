// Refit the public cases outside the timing loop, including the fixed bootstrap samples.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import * as library from 'psychpen'

import { prepare } from '../data.mjs'
import { additional } from './fields.mjs'

const folder = mkdtempSync(join(tmpdir(), 'psychpen-expanded-'))
const scripts = resolve('tests/benchmarks')
const target = 'docs/package-expanded.csv'
try {
  const { data } = await prepare(folder)
  const fields = await additional(library, data)
  writeFileSync(join(folder, 'extra.json'), JSON.stringify(fields))
  const runR = (file) =>
    execFileSync(
      'Rscript',
      ['--vanilla', join(scripts, file), resolve('tests/packageBenchmark.R')],
      { cwd: folder },
    )
  runR('precision/adjusted.R')
  writeFileSync(join(folder, 'extras.csv'), runR('expanded/expanded.R'))
  execFileSync('python3', ['-B', join(scripts, 'expanded/reference.py'), folder], {
    stdio: 'inherit',
  })
  const csv = readFileSync(join(folder, 'expanded.csv'), 'utf8')
  if (process.argv.includes('--check')) assert.equal(csv, readFileSync(target, 'utf8'))
  else writeFileSync(target, csv)
} finally {
  rmSync(folder, { recursive: true, force: true })
}
