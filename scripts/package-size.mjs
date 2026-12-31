import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build, VERSION } from 'vite/rolldown'

import { measure, reportSizes } from './size.ts'

const scratch = mkdtempSync(join(tmpdir(), 'psychpen-size-'))
try {
  const [archive] = JSON.parse(
    execFileSync(
      'npm',
      ['pack', '--json', '--dry-run', '--offline', '--ignore-scripts', '--cache', scratch],
      {
        cwd: 'packages/psychpen',
        encoding: 'utf8',
      },
    ),
  )
  const sizes = { 'npm pack': { raw: archive.unpackedSize, gzip: archive.size } }
  console.log('rolldown', VERSION)
  const path = join(scratch, 'entry.mjs')
  for (const [name, family] of [
    ['spearman', ''],
    ['spearman', '/correlation'],
    ['linearRegression', ''],
    ['cfa', '/sem'],
    ['factorialAnova', '/anova'],
    ['factorialRepeatedMeasuresAnova', '/anova'],
    ['*', ''],
  ]) {
    const entry = fileURLToPath(import.meta.resolve('psychpen' + family)).replaceAll('\\', '/')
    assert(entry.includes('/dist/'))
    const exports = name === '*' ? '*' : '{' + name + '}'
    writeFileSync(path, 'export ' + exports + ' from ' + JSON.stringify(entry))
    const { output } = await build({
      input: path,
      write: false,
      output: { format: 'esm', minify: true },
    })
    assert.equal(output.length, 1)
    const [bundle] = output
    assert.equal(bundle.type, 'chunk')
    assert.equal(bundle.imports.length, 0)
    assert(!bundle.code.includes('node_modules/'))
    sizes['psychpen' + family + ' ' + name] = measure(Buffer.from(bundle.code))
  }
  reportSizes('npm', sizes)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
