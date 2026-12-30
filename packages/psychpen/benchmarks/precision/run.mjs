// Rebuild independent references without running webR or changing either R baseline.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { prepare } from '../data.mjs'

const folder = mkdtempSync(join(tmpdir(), 'psychpen-precision-'))
const scripts = import.meta.dirname
try {
  await prepare(folder)
  const output = execFileSync(
    'Rscript',
    ['--vanilla', join(scripts, 'adjusted.R'), join(scripts, '../run.R')],
    { cwd: folder },
  )
  writeFileSync(join(folder, 'adjusted.csv'), output)
  execFileSync('python3', ['-B', join(scripts, 'verify.py'), folder], { stdio: 'inherit' })
} finally {
  rmSync(folder, { recursive: true, force: true })
}
