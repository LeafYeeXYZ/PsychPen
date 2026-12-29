// Constructed cases, separate from the public high-precision comparisons.
import assert from 'node:assert/strict'

import { extract } from '../../../packages/psychpen/src/core/factors/extract.ts'
import { correlation, dot, gram, matrix } from '../../../packages/psychpen/src/core/matrix.ts'
import { normalSampler } from '../../../packages/psychpen/src/core/random.ts'

function sample(k, trial) {
  const { draw } = normalSampler(100 * trial + k)
  const width = trial % 3
  const load = matrix(
    k * (3 + width),
    k,
    (i, j) => 0.06 * draw() + (i % k === j ? 0.45 + 0.15 * width : 0),
  )
  const factors = matrix(500, k, draw)
  return correlation(load.map((row) => factors.map((z) => dot(row, z) + 0.72 * draw())))
}

// At an interior solution the off-diagonal residual annihilates L (MINRES
// and principal axis) or Ψ⁻¹L (ML). This checks the equations, not fit quality.
function residual(r, { load, h }, method) {
  const model = gram(load)
  let max = 0
  for (let i = 0; i < r.length; i++) {
    for (let a = 0; a < load[i].length; a++) {
      let value = 0
      for (let j = 0; j < r.length; j++) {
        if (i !== j)
          value += ((model[i][j] - r[i][j]) * load[j][a]) / (method === 'ml' ? 1 - h[j] : 1)
      }
      max = Math.max(max, Math.abs(value))
    }
  }
  return max
}

let interior = 0
const worst = { minres: 0, ml: 0, pa: 0 }
const exceptions = []
for (const k of [2, 3, 5, 8, 12]) {
  for (let trial = 0; trial < 20; trial++) {
    const r = sample(k, trial)
    for (const method of ['minres', 'ml', 'pa']) {
      const id = { k, trial, method }
      let fit
      try {
        fit = extract(r, k, method)
      } catch (e) {
        assert.match(e.message, /Principal axis factoring failed to converge/)
        exceptions.push({ ...id, reason: 'did not converge' })
        continue
      }
      if (Math.max(...fit.h) >= 0.995) {
        exceptions.push({ ...id, reason: 'uniqueness at or below 0.005' })
        continue
      }
      const error = residual(r, fit, method)
      assert.ok(error <= 1e-12, JSON.stringify({ ...id, error }))
      worst[method] = Math.max(worst[method], error)
      interior++
    }
  }
}
console.log({ interior, worst, exceptions })
assert.ok(interior >= 296)
