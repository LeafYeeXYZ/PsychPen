import { efa } from 'psychpen/factors'
import { expect, it } from 'vite-plus/test'

import { itemDiagnostics } from '../src/core/factors/scores.ts'
import { multiply, transpose } from '../src/core/matrix.ts'

function walsh(i: number, j: number) {
  let sign = 1
  for (let bits = i & j; bits; bits &= bits - 1) sign = -sign
  return sign
}
const items = [7, 6, 5, 4, 3, 4, 5, 6].map((a, j) =>
  Array.from(
    { length: 256 },
    (_, i) =>
      a * (j < 4 ? 5 * walsh(i, 1) : 3 * walsh(i, 1) + 4 * walsh(i, 2)) + 20 * walsh(i, j + 3),
  ),
)
const options = { iterations: 10, factors: 2 }

function check(x: number, y: number) {
  expect(Math.abs(x - y) / Math.max(1, Math.abs(y))).toBeLessThanOrEqual(1e-12)
}

// benchmarks/precision/factorScores.py checks every row using 100 and 150 digits.
it.each([
  ['regression', 1.6078808562377682, 1.947225800911613],
  ['bartlett', 1.6950922403034032, 2.2328354774142154],
] as const)('scores an oblique solution using %s weights', (scores, x, y) => {
  const fit = efa(items, { ...options, scores })
  check(fit.phi[0][1], 0.6)
  if (!fit.scores) throw new Error('Expected factor scores')
  const { values, weights } = fit.scores
  check(values[0][0], x)
  check(values[0][1], y)
  expect(values).toHaveLength(items[0].length)
  expect(weights).toHaveLength(items.length)
  const [actual, expected] =
    scores === 'bartlett'
      ? [
          multiply(transpose(fit.loadings), weights),
          [
            [1, 0],
            [0, 1],
          ],
        ]
      : [multiply(fit.correlationMatrix, weights), fit.structure]
  actual.forEach((row, i) => row.forEach((v, j) => check(v, expected[i][j])))
  const extremes = efa(
    items.map((col, j) => col.map((v) => v * (j % 2 ? 1e200 : 1e-200))),
    {
      ...options,
      scores,
    },
  )
  if (!extremes.scores) throw new Error('Expected rescaled factor scores')
  check(extremes.scores.values[0][0], x)
  check(extremes.scores.values[0][1], y)
})

it('ranks pattern loadings by magnitude and compares the second to an inclusive cutoff', () => {
  const fit = efa(items, { ...options, rotation: 'varimax', crossLoading: 0.25 })
  expect(fit.scores).toBeUndefined()
  const first = fit.diagnostics[0]
  expect(first).toMatchObject({ primary: 1, secondary: 2, crossLoading: true })
  check(first.complexity, 100 / 82)
  check(first.gap ?? NaN, 14 / Math.sqrt(650))
  expect(fit.diagnostics[4]).toMatchObject({ primary: 2, secondary: 1, crossLoading: false })
  const [tie, one, empty] = itemDiagnostics([[-0.3, 0.1, 0.3], [-0.7], [0, 0]])
  expect(tie).toMatchObject({
    primary: 1,
    secondary: 3,
    primaryLoading: -0.3,
    secondaryLoading: 0.3,
    gap: 0,
    crossLoading: true,
  })
  expect(one).toMatchObject({
    secondary: null,
    secondaryLoading: null,
    gap: null,
    crossLoading: false,
  })
  expect(empty.complexity).toBeNaN()
})

it('rejects unknown scoring methods and invalid loading thresholds', () => {
  for (const crossLoading of [0, -1, Infinity, NaN, 1.001])
    expect(() => efa(items, { ...options, crossLoading })).toThrow(RangeError)
  // @ts-expect-error Check JavaScript callers.
  expect(() => efa(items, { ...options, scores: 'unknown' })).toThrow(RangeError)
})
