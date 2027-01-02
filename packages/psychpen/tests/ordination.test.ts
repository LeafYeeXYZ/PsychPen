import { canonicalCorrelation, principalComponents } from 'psychpen/ordination'
import { afterEach, expect, it, vi } from 'vite-plus/test'

// Complete 100- and 150-digit solutions and base R comparisons in precision/ordination.py.
const x = [
  [2, 5, 4, 7, 1, 3, 4, 8, 6],
  [9, 7, 4, 1, 2, 6, 9, 3, 4],
  [2, 8, 6, 8, 2, 3, 4, 6, 6],
]
const y = [
  [5, 2, 1, 5, 7, 4, 3, 6, 7],
  [4, 6, 3, 8, 3, 5, 5, 3, 4],
]

function check(values: number[], references: number[]) {
  expect(values).toHaveLength(references.length)
  for (const [i, ref] of references.entries())
    expect(Math.abs(values[i] - ref)).toBeLessThanOrEqual(1e-12 * Math.max(1, Math.abs(ref)))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('keeps the complete PCA spectrum when scoring only a subset', () => {
  const fit = principalComponents(x, { components: 2 })
  expect(fit).toMatchObject({ n: 9, rank: 3, components: 2 })
  check(fit.eigenvalues, [2.057573890235464, 0.7549682624734245, 0.18745784729111153])
  check(fit.cumulative, [0.6858579634118214, 0.9375140509029628, 1])
  check(fit.matrix[0], [1, -0.3732544513450796, 0.8120282951677916])
  check(fit.weights[1], [-0.43411013402834286, 0.9004231331957275])
  check(fit.loadings[2], [0.9094109361341793, 0.2845431986345346])
  check(fit.scores[0], [-2.0875815270773237, 0.511773451025495])
  const full = principalComponents(x)
  expect(fit.scores).toEqual(full.scores.map((row) => row.slice(0, 2)))
  for (const [i, row] of full.scores.entries()) {
    const reconstructed = full.weights.map((w) => w.reduce((s, v, j) => s + v * row[j], 0))
    check(
      reconstructed,
      x.map((col) => {
        const mean = col.reduce((s, v) => s + v, 0) / col.length
        const sd = Math.sqrt(col.reduce((s, v) => s + (v - mean) ** 2, 0) / (col.length - 1))
        return (col[i] - mean) / sd
      }),
    )
  }
})

it('reports covariance PCA loadings and scores in the original units', () => {
  const fit = principalComponents(x, { matrix: 'covariance' })
  check(fit.matrix[0], [5.277777777777778, -2.5, 4.375])
  check(fit.eigenvalues, [12.636607858965311, 5.631538349792039, 1.0096315690204285])
  check(fit.explained, [0.6555012722229844, 0.2921259086347455, 0.052372819142270065])
  check(fit.loadings[0], [-1.9248610003932691, 1.0231058116408283, 0.7252188670529489])
  check(fit.scores[0], [5.519167299070906, 0.5968602153424316, 0.3973145481643651])
})

it('excludes dependent dimensions and disallows requests beyond the rank', () => {
  const repeated = [x[0], x[0], x[0]]
  const fit = principalComponents(repeated)
  expect(fit).toMatchObject({ rank: 1, components: 1, explained: [1, 0, 0] })
  check(fit.eigenvalues, [3, 0, 0])
  expect(principalComponents(x.concat(y).map((col) => col.slice(0, 3))).rank).toBe(2)
  for (const components of [-1, 0, 1.5, 2, NaN])
    expect(() => principalComponents(repeated, { components })).toThrow(RangeError)
  // @ts-expect-error Check JavaScript callers.
  expect(() => principalComponents(x, { matrix: 'raw' })).toThrow(RangeError)
})

it('matches both sides of a rectangular canonical fit and sequential tests', () => {
  const fit = canonicalCorrelation(x, y)
  expect(fit.n).toBe(9)
  check(fit.correlations, [0.8231655584181186, 0.36777871133458384])
  expect(fit.tests.map((t) => t.df)).toEqual([6, 2])
  check(
    fit.tests.map((t) => t.lambda),
    [0.27879046667516993, 0.8647388194890728],
  )
  check(
    fit.tests.map((t) => t.chiSquare),
    [6.386473974076863, 0.7266388021567908],
  )
  check(
    fit.tests.map((t) => t.p),
    [0.3813169879114822, 0.6953642979191786],
  )
  check(fit.x.weights[2], [1.4864191585215372, 0.23222304610693642])
  check(fit.x.structure[0], [0.10066883432587624, 0.8970926049199482])
  check(fit.x.crossLoadings[1], [0.34500897396476093, -0.2666871257653331])
  check(fit.x.redundancy, [0.11309320475122583, 0.09083640920016478])
  check(fit.y.redundancy, [0.3917074949999763, 0.05706947737932])
  check(fit.x.scores[0], [-0.13245798411423584, -1.4813572566072881])
  check(fit.y.scores[0], [-0.35576835426589126, -0.16072212760424234])
  const reverse = canonicalCorrelation(y, x)
  check(reverse.correlations, fit.correlations)
  check(reverse.y.redundancy, fit.x.redundancy)
  check(reverse.x.redundancy, fit.y.redundancy)
})

it('preserves standardized solutions under large shifts and extreme scales', () => {
  const rescaled = [
    x[0].map((v) => v + 1e14),
    x[1].map((v) => v * 1e-200),
    x[2].map((v) => v * 1e200),
  ]
  check(principalComponents(rescaled).scores.flat(), principalComponents(x).scores.flat())
  check(
    canonicalCorrelation(rescaled, y).x.scores.flat(),
    canonicalCorrelation(x, y).x.scores.flat(),
  )
  expect(() => principalComponents(rescaled, { matrix: 'covariance' })).toThrow(RangeError)
})

it('resolves null correlations and near-perfect roots without subtractive cancellation', () => {
  const a = [1, -1, 0, 0, 0, 0, 0, 0]
  const b = [0, 0, 1, -1, 0, 0, 0, 0]
  const c = [0, 0, 0, 0, 1, -1, 0, 0]
  const d = [0, 0, 0, 0, 0, 0, 1, -1]
  const fit = canonicalCorrelation([a, b], [a.map((v, i) => v + c[i]), d])
  check(fit.correlations, [Math.SQRT1_2, 0])
  expect(fit.tests[1]).toEqual({ lambda: 1, chiSquare: 0, df: 1, p: 1 })
  for (const set of [fit.x, fit.y]) {
    const variance = set.scores.reduce((s, row) => s + row[1] ** 2, 0) / 7
    check([variance], [1])
  }
  const strong = canonicalCorrelation([a], [a.map((v, i) => v + b[i] * 1e-6)])
  check([strong.tests[0].chiSquare], [5.5 * Math.log1p(1e12)])
})

it('rejects invalid, constant, incomplete or jointly singular inputs', () => {
  const flat = x[0].map(() => 5)
  for (const data of [
    [],
    [x[0]],
    [
      [1, 2],
      [2, 1],
    ],
    [x[0], flat],
    [x[0], [2, 3, 4]],
    Array<number[]>(257).fill(x[0]),
  ])
    expect(() => principalComponents(data)).toThrow(RangeError)
  for (const group of [
    [],
    [x[0]],
    [flat],
    [y[0], y[0]],
    [[1, 2, 3]],
    x.map((col) => col.slice(0, 4)),
  ])
    expect(() => canonicalCorrelation(x, group)).toThrow(RangeError)
  expect(() =>
    canonicalCorrelation(
      [[1, 2, 3]],
      [
        [2, 3, 4],
        [1, 3, 2],
      ],
    ),
  ).toThrow(RangeError)
  expect(() => canonicalCorrelation([x[0].map(() => NaN)], y)).toThrow(TypeError)
  expect(() => principalComponents([x[0], x[1].map(() => Infinity)])).toThrow(TypeError)
})

it('keeps accelerated and TypeScript matrix products and decompositions consistent', () => {
  const sample = Array.from({ length: 20 }, (_, j) =>
    Array.from({ length: 1250 }, (_v, i) => Math.sin(((i + 1) * (j + 1)) / 17)),
  )
  const fit = () => [
    principalComponents(sample, { components: 2 }).scores,
    canonicalCorrelation(sample.slice(0, 9), sample.slice(9)).correlations,
  ]
  const accelerated = fit()
  vi.stubGlobal('WebAssembly', undefined)
  expect(fit()).toEqual(accelerated)
})
