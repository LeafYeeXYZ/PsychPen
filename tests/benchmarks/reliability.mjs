// node tests/benchmarks/reliability.mjs after building the package.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import * as psychpen from 'psychpen'

import { comparisons } from '../numericReference.ts'
import { cases } from './cases.mjs'
import { prepare } from './data.mjs'

const folder = mkdtempSync(join(tmpdir(), 'psychpen-reliability-'))
try {
  const { data } = await prepare(folder)
  const tests = cases(psychpen, data)
  const script = fileURLToPath(new URL('./reliability.R', import.meta.url))
  execFileSync('Rscript', ['--vanilla', script], { cwd: folder, timeout: 120000 })
  const reference = JSON.parse(readFileSync(join(folder, 'reliability.json'), 'utf8'))
  const { check, report } = comparisons()
  const [group, , speed] = data.neuro
  const reversed = psychpen.mannWhitney(
    speed.filter((_, i) => group[i] !== 1),
    speed.filter((_, i) => group[i] === 1),
  )
  const p = tests.MannWhitney.fn()[1]
  check(
    'Mann–Whitney p ratio',
    [p / reference.rankP[0], reversed.p / reference.rankP[0]],
    [1, 1],
    1e-12,
    'NeuroCog',
  )
  for (const key of ['Alpha', 'Dichotomous', 'Omega'])
    check(key, tests[key].fn(), reference[key], key === 'Omega' ? 1e-6 : 1e-12, tests[key].sample)

  for (const key of ['growth', 'sleep']) {
    const actual = psychpen.icc(data[key])
    for (const field of ['icc', 'low', 'high'])
      check(
        'ICC ' + field,
        actual.map((row) => row[field]),
        reference[key][field],
        1e-5,
        key,
      )
  }
  for (const key of ['HLM', 'LMM']) {
    const { fn, fields, sample } = tests[key]
    const values = fn().slice(1) // omit the null-model ICC
    check('Fixed effects', values.slice(0, 2), reference[key].slice(0, 2), 1e-7, sample)
    check('Standard errors', values.slice(2, 4), reference[key].slice(2, 4), 1e-5, sample)
    check('Log likelihood', values.slice(4, 5), reference[key].slice(4, 5), 1e-9, sample)
    check(
      'Variance components',
      values.slice(5),
      reference[key].slice(5),
      1e-4,
      sample + ' ' + fields.slice(6).join('/'),
    )
  }
  report()
} finally {
  rmSync(folder, { recursive: true, force: true })
}
