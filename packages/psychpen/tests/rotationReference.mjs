import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { transpose } from '../src/core/matrix.ts'
import { efa, tuckerCongruence } from '../src/factors.ts'
import { numericRows } from './datasets.ts'

const cwd = fileURLToPath(new URL('../', import.meta.url))
const { rows, result: r } = JSON.parse(
  execFileSync('Rscript', ['tests/rotationReference.R'], { cwd, encoding: 'utf8' }),
)
const records = numericRows('bfi', ['N1', 'N2', 'N3', 'C1', 'C2', 'C3']).slice(0, 600)
const reference = JSON.parse(
  execFileSync('python3', ['-B', 'tests/precision/rotation.py'], {
    cwd,
    encoding: 'utf8',
    input: JSON.stringify({ rows, records }),
  }),
)
const columns = transpose(records)
const target = columns.map((_, i) => (i < 3 ? [null, 0] : [0, null]))
const {
  loadings: load,
  phi,
  bootstrap,
} = efa(columns, {
  factors: 2,
  rotation: 'target',
  target,
  iterations: 10,
  bootstrap: 10,
  seed: 2026,
})
const { lower, upper, primary, congruence, valid } = bootstrap
const { matrix } = tuckerCongruence(
  load,
  load.map(([x, y]) => [-y + 0.1, x + 0.02]),
)
assert.equal(valid, 10)
const actual = { load, phi, matrix, lower, upper, primary, congruence }
const errors = (a, b) => b.map((v, i) => Math.abs(a[i] - v) / Math.max(1, Math.abs(v)))
const results = {}
for (const [key, values] of Object.entries(reference)) {
  const x = actual[key].flat(),
    y = r[key].flat()
  assert.equal(x.length, values.length)
  assert.equal(y.length, values.length)
  assert.ok(y.every(Number.isFinite), key)
  const psychpen = errors(x, values),
    native = errors(y, values)
  const limit = key === 'primary' ? 0 : 1e-12
  results[key] = {
    count: values.length,
    PsychPen: Math.max(...psychpen),
    R: Math.max(...native),
    difference: Math.max(...x.map((v, i) => Math.abs(v - y[i]))),
    aboveLimitR: native.flatMap((v, i) => (v > limit ? [i] : [])).join(','),
  }
  assert.ok(Math.max(...psychpen) <= limit, JSON.stringify({ key, x, values }))
}
console.table(results)
