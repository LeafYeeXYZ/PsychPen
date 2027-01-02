import { discriminantAnalysis, type DiscriminantOptions } from 'psychpen/discriminant'
import { expect, it } from 'vite-plus/test'

const data = [
  [3, 0, 5, 6, 4, 2, 2, 1, 5, 8, 4, 7, 3, 7, 5],
  [6, 0, 2, 1, 4, 1, 5, 1, 6, 5, 1, 8, 2, 2, 1],
]
const groups = 'ZARRAAZAZRAZZAR'.split('')

// precision/discriminant.py checks all posterior probabilities against 100-digit
// bivariate normal densities and R's MASS fits using these same held-out rows.
it.each([
  {
    method: 'lda' as const,
    training: [0.01274835218034, 0.496098366652832, 0.491153281166827],
    validation: [0.036669720008212, 0.588796608345523, 0.374533671646264],
    custom: [0.018411532787088, 0.354755304061835, 0.626833163151077],
    predicted: 'ZAARZAZAZARZARA',
    confusion: [
      [4, 1, 0],
      [1, 3, 2],
      [0, 3, 1],
    ],
    correct: 8,
  },
  {
    method: 'qda' as const,
    training: [0.015562812771949, 0.503765528001809, 0.480671659226242],
    validation: [0.031701706430622, 0.851640288872159, 0.11665800469722],
    custom: [0.021976461439331, 0.708455489973296, 0.269568048587373],
    predicted: 'ZAAARAZAZZAZAAR',
    confusion: [
      [4, 1, 0],
      [0, 5, 1],
      [1, 2, 1],
    ],
    correct: 10,
  },
])('matches independent $method predictions in original case and group order', (expected) => {
  const options = { method: expected.method, folds: 4 }
  const result = discriminantAnalysis(data, groups, options)
  expect(result.levels).toEqual(['Z', 'A', 'R'])
  expect(result.counts).toEqual([5, 6, 4])
  expect(result.means).toEqual([
    [4, 5.4],
    [3, 1.5],
    [6, 2.25],
  ])
  expect(result.priors).toEqual([5 / 15, 6 / 15, 4 / 15])
  expect(result.foldIds).toEqual([4, 4, 4, 3, 2, 3, 1, 1, 3, 2, 2, 1, 2, 3, 1])
  expect(result.training.predicted).toEqual('ZAARZAZAZRAZARR'.split(''))
  expect(result.training.confusion).toEqual([
    [4, 1, 0],
    [1, 4, 1],
    [0, 1, 3],
  ])
  expect(result.training.accuracy).toBe(11 / 15)
  expect(result.validation.predicted).toEqual(expected.predicted.split(''))
  expect(result.validation.confusion).toEqual(expected.confusion)
  expect(result.validation.accuracy).toBe(expected.correct / 15)
  const custom = discriminantAnalysis(data, groups, { ...options, prior: [0.2, 0.3, 0.5] })
  for (const key of ['training', 'validation', 'custom'] as const) {
    const fit = key === 'custom' ? custom.validation : result[key]
    expect(fit.probabilities[2]).toEqual(expected[key].map((v) => expect.closeTo(v, 12)))
    for (const row of fit.probabilities) expect(row.reduce((a, b) => a + b)).toBeCloseTo(1, 14)
  }
})

it.each(['lda', 'qda'] as const)('excludes all other held-out rows from the %s fit', (method) => {
  const original = discriminantAnalysis(data, groups, { method })
  const changed = discriminantAnalysis([data[0].with(0, 99), data[1]], groups, { method })
  expect(original.folds).toBe(4)
  expect(original.foldIds[0]).toBe(original.foldIds[2])
  expect(original.validation.probabilities[2]).toEqual(changed.validation.probabilities[2])
  expect(original.training.probabilities[2]).not.toEqual(changed.training.probabilities[2])
})

it.each(['lda', 'qda'] as const)('preserves %s predictions across changes of units', (method) => {
  const scaled = [data[0].map((x) => 1e15 - x), data[1].map((y) => y * 1e-200)]
  const original = discriminantAnalysis(data, groups, { method })
  const changed = discriminantAnalysis(scaled, groups, { method })
  for (const key of ['training', 'validation'] as const) {
    expect(changed[key].predicted).toEqual(original[key].predicted)
    expect(changed[key].probabilities.flat()).toEqual(
      original[key].probabilities.flat().map((v) => expect.closeTo(v, 12)),
    )
  }
})

it.each(['lda', 'qda'] as const)(
  'retains unequal priors for a distant %s observation',
  (method) => {
    // Both groups in the first fold contain 1, 2 and 3, giving identical densities.
    const result = discriminantAnalysis(
      [[1e12, 2, 1, 2, 3, 3, 1, 1, 2, 2, 3, 3]],
      'AAAAAABBBBBB'.split(''),
      { method, folds: 2, prior: [0.2, 0.8] },
    )
    expect(result.validation.predicted[0]).toBe('B')
    expect(result.validation.probabilities[0]).toEqual([
      expect.closeTo(0.2, 14),
      expect.closeTo(0.8, 14),
    ])
  },
)

it('uses seeded, stratified folds and equal priors with deterministic ties', () => {
  const options = { seed: 0, prior: 'equal' as const }
  const labels = 'ZZZZZZAAAAAA'.split('')
  const values = [[0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]]
  const result = discriminantAnalysis(values, labels, options)
  expect(result).toEqual(discriminantAnalysis(values, labels, options))
  expect(result.foldIds).not.toEqual(discriminantAnalysis(values, labels, { seed: 1 }).foldIds)
  expect(result.priors).toEqual([0.5, 0.5])
  expect(result.training.predicted).toEqual(Array(12).fill('Z'))
  expect(result.folds).toBe(5)
  for (const start of [0, 6]) expect(new Set(result.foldIds.slice(start, start + 6)).size).toBe(5)
})

it('reports rank failure separately when a training split alone is singular', () => {
  const singular = [data[0].with(8, 3), data[1]]
  expect(() => discriminantAnalysis(singular, groups, { method: 'qda' })).toThrow('第 1 折')
  for (const col of [data[0], Array(15).fill(0), data[0].map((x) => 2 * x + 3)])
    expect(() => discriminantAnalysis([data[0], col], groups)).toThrow('奇异')
})

it('rejects invalid samples, priors and fold settings', () => {
  const invalid: DiscriminantOptions[] = [
    { prior: [1] },
    { prior: [0.5, 0, 0.5] },
    { prior: [0.1, 0.2, 0.3] },
    { prior: [NaN, 0.5, 0.5] },
    { folds: 1 },
    { folds: 5 },
    { folds: 2.5 },
    { seed: -1 },
    { method: 'qda', folds: 2 },
  ]
  for (const opts of invalid) expect(() => discriminantAnalysis(data, groups, opts)).toThrow()
  for (const labels of [
    groups.slice(1),
    groups.with(0, ' '),
    groups.with(0, 'single'),
    Array(15).fill('A'),
  ])
    expect(() => discriminantAnalysis(data, labels)).toThrow()
  expect(() => discriminantAnalysis([[1, 2, 3, 4]], 'AABB'.split(''))).toThrow()
  expect(() => discriminantAnalysis([data[0].with(0, Infinity)], groups)).toThrow()
  expect(() => discriminantAnalysis(Array(101).fill(data[0]), groups)).toThrow()
})
