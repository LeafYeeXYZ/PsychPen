import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import * as sheet from 'psychpen/sheet'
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
  const methods = Object.keys(sheet).filter((key) => /^(read|write)/.test(key))
  for (const [name, family] of [
    ['spearman', ''],
    ['spearman', '/correlation'],
    ['linearRegression', ''],
    ['cfa', '/sem'],
    ['factorialAnova', '/anova'],
    ['factorialRepeatedMeasuresAnova', '/anova'],
    ['*', ''],
    ...[...methods, 'importFormats'].map((key) => [key, '/sheet']),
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
    const label = 'psychpen' + family + ' ' + name
    const total = { raw: 0, gzip: 0 }
    const included = []
    const lazy = name === 'readSheet' || name === 'writeSheet'
    if (!lazy) assert.equal(output.length, 1, label)
    for (const chunk of output) {
      assert.equal(chunk.type, 'chunk')
      if (!lazy) assert.equal(chunk.imports.length, 0)
      assert(!chunk.code.includes('node_modules/'))
      const size = measure(Buffer.from(chunk.code))
      total.raw += size.raw
      total.gzip += size.gzip
      for (const [id, mod] of Object.entries(chunk.modules)) {
        if (!/\/dist\/(core\/sheet\/|(?:sheet|zip)\.js$)/.test(id.replaceAll('\\', '/'))) continue
        assert.equal(family, '/sheet', label + ' includes ' + id)
        if (chunk.isEntry && lazy)
          assert(!/\/(xls|xlsx|writeXlsx|parquet|sav|dta|zip)\.js$/.test(id), id)
        included.push(...mod.renderedExports.filter((key) => methods.includes(key)))
      }
    }
    if (family === '/sheet') {
      const expected = methods.filter((key) =>
        lazy ? key.startsWith(name.replace('Sheet', '')) : key === name,
      )
      assert.equal(included.length, expected.length, label)
      assert.deepEqual(new Set(included), new Set(expected), label)
    }
    sizes[label] = total
  }
  reportSizes('npm', sizes)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
