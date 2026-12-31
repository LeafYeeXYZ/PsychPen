// Rebuild independent references without running webR or changing either R baseline.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { prepare } from '../data.mjs'

const scripts = import.meta.dirname
const check = process.argv[2] === '--check'
if (process.argv.length !== (check ? 3 : 2)) throw new Error('Usage: precision/run.mjs [--check]')
const folder = mkdtempSync(join(tmpdir(), 'psychpen-precision-'))
try {
  await prepare(folder)
  const output = execFileSync(
    'Rscript',
    ['--vanilla', join(scripts, 'adjusted.R'), join(scripts, '../run.R')],
    { cwd: folder },
  )
  writeFileSync(join(folder, 'adjusted.csv'), output)
  execFileSync('python3', ['-B', join(scripts, 'verify.py'), folder], { stdio: 'inherit' })
  const csv = readFileSync(join(folder, 'package-precision.csv'), 'utf8')
  const target = join(scripts, '../results/package-precision.csv')
  if (!check) writeFileSync(target, csv)
  else {
    const saved = readFileSync(target, 'utf8').split('\n')
    const rows = csv.split('\n')
    for (let i = 0; i < Math.max(saved.length, rows.length); i++) {
      if (saved[i] !== rows[i])
        throw new Error(
          'Independent reference or adjusted R output changed: ' + (rows[i] || saved[i]),
        )
    }
  }
} finally {
  rmSync(folder, { recursive: true, force: true })
}
