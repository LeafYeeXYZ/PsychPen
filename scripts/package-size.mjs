import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const scratch = mkdtempSync(join(tmpdir(), 'psychpen-size-'))
try {
  const roll = resolve('node_modules/.bin/rolldown')
  console.log(execFileSync(roll, ['--version'], { encoding: 'utf8' }).trim())
  const path = join(scratch, 'entry.mjs'),
    dest = join(scratch, 'bundle.mjs')
  for (const [name, family] of [
    ['spearman', ''],
    ['spearman', '/correlation'],
    ['linearRegression', ''],
    ['cfa', '/sem'],
    ['*', ''],
  ]) {
    const entry = fileURLToPath(import.meta.resolve('psychpen' + family))
    assert(entry.includes('/dist/'))
    const exports = name === '*' ? '*' : '{' + name + '}'
    writeFileSync(path, 'export ' + exports + ' from ' + JSON.stringify(entry))
    execFileSync(roll, [path, '--format', 'esm', '--minify', '--file', dest], { cwd: scratch })
    const data = readFileSync(dest)
    assert(!data.includes('node_modules/'))
    console.log(
      'psychpen' + family,
      name,
      data.length,
      'B',
      gzipSync(data, { level: 6 }).length,
      'B gzip',
    )
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
