import {
  compareDependentCorrelations,
  correlationPairs,
  type CorrelationPairOptions,
} from 'psychpen/correlation'
import { expect, it } from 'vite-plus/test'

const x = [5, 8, 3, 9, 1, 7, 4, 6, 2, 10, 11, 12]
const y = [6, 4, 5, 10, 3, 8, 1, 7, 2, 9, 12, 11]
const z = [9, 3, 10, 6, 2, 9, 7, 1, 12, 8, 4, 5]
const w = [2, 7, 4, 3, 12, 8, 10, 11, 6, 9, 1, 5]

// precision/dependent.py checks centered products, the Williams determinant and the
// Wishart covariance of the Fisher-transform gradients for Dunn–Clark.
// Cross-checked with psych::paired.r and psych::r.test(..., pooled = FALSE).
it.each([
  [1, 3.793502428000803, 0.004259667742545618, 3.886330160486167, 0.00010177107068741595],
  [20, 19.043647489256855, 1.116899311839741e-49, 19.943097445716656, 1.7207275581546543e-88],
])('compares shared and distinct pairs with %i blocks', (copies, t, pt, score, pz) => {
  const [a, b, c, d] = [x, y, z, w].map((column) =>
    Array.from({ length: copies }, () => column).flat(),
  )
  const n = x.length * copies
  const shared = compareDependentCorrelations([a, b, c])
  const distinct = compareDependentCorrelations([a, b, c, d])
  expect(shared).toMatchObject({ method: 'williams', n, df: n - 3 })
  expect(distinct).toMatchObject({ method: 'dunnClark', n })
  if (shared.method !== 'williams' || distinct.method !== 'dunnClark') throw new Error()
  expect(shared.first).toBeCloseTo(123 / 143, 14)
  expect(shared.second).toBeCloseTo(-0.2506558663716013, 14)
  expect(shared.difference).toBeCloseTo(1.1107957265114614, 14)
  expect(shared.t).toBeCloseTo(t, 12)
  expect(shared.p / pt).toBeCloseTo(1, 12)
  expect(distinct.second).toBeCloseTo(-0.3464948741019195, 14)
  expect(distinct.difference).toBeCloseTo(1.2066347342417796, 14)
  expect(distinct.z).toBeCloseTo(score, 12)
  expect(distinct.p / pz).toBeCloseTo(1, 12)
  expect(compareDependentCorrelations([a, c, b])).toMatchObject({ t: expect.closeTo(-t, 12) })
  expect(compareDependentCorrelations([c, d, a, b])).toMatchObject({
    z: expect.closeTo(-score, 12),
  })
})

it('retains the difference and its uncertainty for nearly parallel columns', () => {
  const nearX = x.map((v, i) => 1e6 * v + y[i])
  const nearY = y.map((v, i) => 1e6 * v + z[i])
  const overlap = compareDependentCorrelations([x, y, nearY])
  const nonoverlap = compareDependentCorrelations([x, nearX, z, w])
  expect(overlap).toMatchObject({ t: expect.closeTo(0.4829516513037149, 13) })
  expect(nonoverlap).toMatchObject({ z: expect.closeTo(35.62268334495522, 12) })
  expect(() => compareDependentCorrelations([x, nearX, y, w])).toThrow()
})

it('rejects incomplete, undersized, constant and linearly dependent samples', () => {
  for (const data of [
    [x, y],
    [x, y, z, w, x],
    [x, y, z.slice(1)],
    [x, y, z.with(2, NaN)],
    [x, y, z].map((v) => v.slice(0, 3)),
    [x, y, z, w].map((v) => v.slice(0, 4)),
    [x, y, x],
    [x, y, z, x.map(() => 1)],
    [x, y, z, x.map((v, i) => v + z[i])],
  ])
    expect(() => compareDependentCorrelations(data)).toThrow()
})

const data = [
  [null, ...x.slice(1)],
  y.with(1, NaN),
  [...z.slice(0, 3), undefined, null, ...z.slice(5)],
]
const controls = [w.with(7, NaN)]

// R cor.test on each complete subset (Spearman t approximation above nine
// pairs), and residuals from lm with one control and n − 3 test degrees of freedom.
const reference = {
  pearson: [
    [8, 0.9160161385705434, 0.00138919373952775],
    [10, 0.9194239525158789, 0.00016717762457077673],
    [9, -0.5288360040519042, 0.14322833549856506],
    [9, -0.5101378157262236, 0.16057994688429597],
  ],
  spearman: [
    [8, 0.904761904761905, 0.004563492063492064],
    [10, 0.8909090909090908, 0.0005421442248338693],
    [9, -0.5333333333333333, 0.14752535273368605],
    [9, -0.5355695416036628, 0.1372619794414504],
  ],
  kendall: [
    [8, 0.7857142857142857, 0.005505952380952417],
    [10, 0.7333333333333333, 0.002212852733685988],
    [9, -0.38888888888888895, 0.18018077601410934],
    [9, -0.47892074434615944, 0.07473549830588246],
  ],
  partial: [
    [7, 0.9478859181362225, 0.004003048560830518],
    [9, 0.897788112136943, 0.0024691237451001215],
    [8, -0.7155723503876785, 0.070596935121565],
    [8, -0.6678118001286962, 0.10113613772023687],
  ],
}

it.each(['pearson', 'spearman', 'kendall', 'partial'] as const)(
  'recomputes %s on each effective sample',
  (method) => {
    const options = { method, controls: method === 'partial' ? controls : undefined }
    const full = [...correlationPairs(data, options)]
    expect(full).toEqual([...correlationPairs(data, { ...options, missing: 'listwise' })])
    expect(full.map((row) => row.n)).toEqual(Array(3).fill(reference[method][0][0]))
    const pairs = [...correlationPairs(data, { ...options, missing: 'pairwise' })]
    expect(pairs.map(({ i, j }) => [i, j])).toEqual([
      [0, 1],
      [0, 2],
      [1, 2],
    ])
    if (method === 'spearman' || method === 'kendall')
      expect(pairs.map(({ test }) => test?.tied)).toEqual([false, false, true])
    ;[full[0], ...pairs].forEach(({ n, test }, i) => {
      const [count, r, p] = reference[method][i]
      expect(n).toBe(count)
      expect(test?.method).toBe(method)
      expect(test?.r).toBeCloseTo(r, 13)
      expect(test?.p).toBeCloseTo(p, 13)
    })
  },
)

it('keeps the pair count and marks only untestable pairs as unavailable', () => {
  const short = [
    [1, 2, 3, 4],
    [1, 2, 1, NaN],
    [NaN, NaN, 1, 1],
  ]
  const pairs = [...correlationPairs(short, { missing: 'pairwise' })]
  expect(pairs[0]).toMatchObject({ n: 3, test: { df: 1, ci: undefined } })
  expect(pairs.slice(1)).toEqual([
    { i: 0, j: 2, n: 2, test: undefined },
    { i: 1, j: 2, n: 1, test: undefined },
  ])
  const adjusted = [
    ...correlationPairs([x, y, z], { method: 'partial', missing: 'pairwise', controls: [x] }),
  ]
  expect(adjusted.map(({ test }) => Boolean(test))).toEqual([false, false, true])
  expect(() => [...correlationPairs(short)]).toThrow()
  expect(() => [...correlationPairs([x, y, z], { method: 'partial', controls: [x] })]).toThrow()
})

it.each([1, -1])('omits Fisher intervals at perfect correlation %i', (sign) => {
  const columns = [x, x.map((v) => sign * v)]
  for (const missing of ['pairwise', 'listwise'] as const) {
    const [ordinary] = correlationPairs(columns, { missing })
    const [partial] = correlationPairs(columns, { missing, method: 'partial', controls: [w] })
    for (const pair of [ordinary, partial])
      expect(pair.test).toMatchObject({ r: sign, ci: undefined })
  }
})

it('validates column alignment, controls, finite values and options', () => {
  for (const invalid of [[x], [x, y.slice(1)], [x, y.with(0, Infinity)]])
    expect(() => [...correlationPairs(invalid, { missing: 'pairwise' })]).toThrow()
  const invalidOptions: CorrelationPairOptions[] = [
    { alpha: 1 },
    // @ts-expect-error Unknown method supplied by a JavaScript caller.
    { method: 'bad' },
    // @ts-expect-error Invalid missing-data rule.
    { missing: 'bad' },
    { method: 'partial' },
    { controls },
    { method: 'partial', controls: [w.slice(1)] },
    { method: 'spearman', alpha: 0.1 },
  ]
  for (const options of invalidOptions) expect(() => [...correlationPairs(data, options)]).toThrow()
})
