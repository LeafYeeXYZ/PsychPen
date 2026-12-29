// Independent check outside the single-factor README benchmark.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { polyMatrix } from '../../../packages/psychpen/src/core/ordinal.ts'
import { efa } from '../../../packages/psychpen/src/factors.ts'
import { prepare } from '../data.mjs'

const folder = mkdtempSync(join(tmpdir(), 'psychpen-efa-'))

// These numeric item blocks have no quoted fields or embedded commas.
function items(name, start, p) {
  const rows = readFileSync(join(folder, 'raw', name + '.csv'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(',').slice(start, start + p))
    .filter((row) => row.every((v) => v !== ''))
  return Array.from({ length: p }, (_, j) => rows.map((row) => Number(row[j])))
}

try {
  const { data } = await prepare(folder)
  const cases = []
  function add(name, columns, factors, ordinal = false) {
    const models = {}
    for (const extraction of ['minres', 'ml', 'pa']) {
      models[extraction] = {}
      for (const rotation of ['none', 'varimax', 'promax', 'oblimin', 'geominQ']) {
        const fit = efa(columns, { factors, ordinal, extraction, rotation })
        models[extraction][rotation] = {
          loadings: fit.loadings,
          phi: fit.phi,
          structure: fit.structure,
          variance: fit.variance,
          items: fit.items.map((row) => row.slice(0, 3)),
          fit: fit.fit[0],
          summary: [fit.kmo, fit.chi, fit.df, fit.pValue],
          eigen: fit.spectrum.map((row) => row[0]),
          common: fit.spectrum.map((row) => row[1]),
        }
      }
    }
    cases.push({ name, columns, factors, models, poly: ordinal ? polyMatrix(columns) : null })
  }
  add('NeuroCog', items('NeuroCog', 2, 7), 2)
  add('HS1939', data.hs, 3)
  for (const ordinal of [false, true]) {
    add('small.msq', items('small.msq', 1, 12), 2, ordinal)
    add('bfi E/N', items('bfi', 11, 10), 2, ordinal)
  }
  add('bfi', items('bfi', 1, 25), 5)
  writeFileSync(join(folder, 'efa.json'), JSON.stringify(cases))
  execFileSync('python3', ['-B', 'tests/benchmarks/precision/multifactor.py', folder], {
    stdio: 'inherit',
  })
} finally {
  rmSync(folder, { recursive: true, force: true })
}
