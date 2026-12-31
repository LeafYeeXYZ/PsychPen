import { compareSem, type SemModel, type SemTerm } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

import { numericRows } from './datasets'
import nonlinear from './precision/semNonlinear.json'

it.each(['ML', 'MLR'] as const)('%s 近乎恰好拟合的约束模型保留单自由度检验精度', (estimator) => {
  const rows = numericRows('HS1939', ['x6', 'x5', 'x9']).map(([x, m, y]) => ({ x, m, y }))
  const free = {
    estimator,
    terms: [
      { lhs: 'm', op: '~', rhs: 'x', label: 'a' },
      { lhs: 'y', op: '~', rhs: 'm', label: 'b' },
      { lhs: 'y', op: '~', rhs: 'x', label: 'c' },
    ],
  } as const
  const { models } = compareSem(rows, [free, { ...free, constraints: { c: 'a*b' } }])
  const { chi, df, p } = models[1].fit
  const [expectedChi, expectedP] = nonlinear.near[estimator]
  expect(df).toBe(1)
  expect(Math.abs(chi - expectedChi)).toBeLessThanOrEqual(1e-12)
  expect(Math.abs(p - expectedP)).toBeLessThanOrEqual(1e-12)
})

function records(names: string[]) {
  return numericRows('bfi', names).map((row) =>
    Object.fromEntries(names.map((v, i) => [v, row[i]])),
  )
}

function precise(actual: number | undefined, expected: number) {
  expect(Math.abs(Number(actual) / expected - 1)).toBeLessThanOrEqual(1e-12)
}

// Closed forms in precision/semComparison.py, evaluated at 100 and 150 digits.
for (const [estimator, chi, p] of [
  ['ML', 109.50832980529105, 1.25575712978461e-25],
  ['MLR', 96.50793184297994, 8.888702160321008e-23],
] as const) {
  it(`${estimator} 按自由度确定差值方向并比较饱和模型与零协方差模型`, () => {
    const rows = records(['N3', 'E2'])
    const {
      comparisons: [pair],
      models: [second, first],
    } = compareSem(rows, [
      { name: 'zero', estimator, terms: [{ lhs: 'N3', op: '~~', rhs: 'E2', fixed: 0 }] },
      { name: 'free', estimator, terms: [{ lhs: 'E2', op: '~~', rhs: 'N3' }] },
    ])
    expect(first.n).toBe(2773)
    expect(pair).toMatchObject({
      first: 'free',
      second: 'zero',
      method: estimator,
      nested: true,
      df: 1,
    })
    precise(pair.chi, chi)
    precise(Math.log(Number(pair.p)), Math.log(p))
    precise(pair.deltaAic, 109.50832980529105 - 2)
    precise(pair.deltaBic, 109.50832980529105 - Math.log(first.n))
    expect(pair.deltaCfi).toBe(second.fit.cfi - first.fit.cfi)
    expect(pair.deltaTli).toBe(second.fit.tli - first.fit.tli)
    expect(pair.deltaRmsea).toBe(second.fit.rmsea - first.fit.rmsea)
    expect(pair.deltaSrmr).toBe(second.fit.srmr - first.fit.srmr)
  })
}

const N = ['N1', 'N2', 'N3', 'N4']
const E = ['E1', 'E2', 'E3', 'E4']
it('WLSMV 固定两个阈值后用联合频数核验缩放平移差异检验', () => {
  const rows = records(N).map((row) => Object.fromEntries(N.map((k) => [k, Number(row[k] > 3)])))
  const free: SemModel = { estimator: 'WLSMV', factors: { N } }
  const {
    comparisons: [pair],
    models: [a, b],
  } = compareSem(rows, [
    free,
    {
      ...free,
      terms: [
        { lhs: 'N2', op: '|', rhs: 't1', fixed: 0 },
        { lhs: 'N3', op: '|', rhs: 't1', fixed: 0 },
      ],
    },
  ])
  expect(a.n).toBe(2716)
  expect(pair).toMatchObject({ nested: true, method: 'WLSMV', df: 2 })
  precise(pair.chi, 32.35319629784192)
  precise(pair.p, 9.431758843786022e-8)
  expect(pair.chi).not.toBeCloseTo(b.fit.chi - a.fit.chi, 3)
  expect(pair.deltaAic).toBeUndefined()
  expect(pair.deltaBic).toBeUndefined()
})

const rows = records([...N, ...E, 'gender', 'age', 'education'])
const free: SemModel = { name: 'free', estimator: 'ML', factors: { N, E } }
const sameN: SemTerm[] = [
  { lhs: 'N', op: '=~', rhs: 'N2', label: 'a' },
  { lhs: 'N', op: '=~', rhs: 'N3', label: 'a' },
]
const sameE: SemTerm[] = [
  { lhs: 'E', op: '=~', rhs: 'E3', label: 'b' },
  { lhs: 'E', op: '=~', rhs: 'E4', label: 'b' },
]

// lavaan 0.7-4, cfa with the default optimizer and lavTestLRT.
for (const [estimator, chi] of [
  ['ML', 72.2175729462],
  ['MLR', 68.3633512394],
  ['WLSMV', 184.2074295396],
] as const) {
  it(`${estimator} 复核两个因子分别约束载荷相等时的 lavaan 差异检验`, () => {
    const {
      comparisons: [pair],
      models: [a, b],
    } = compareSem(rows, [
      { ...free, estimator },
      { name: 'equal', estimator, factors: { E, N }, terms: [...sameE, ...sameN] },
    ])
    expect(a.n).toBe(2447)
    expect(pair).toMatchObject({ nested: true, method: estimator, df: 2 })
    expect(pair.chi).toBeCloseTo(chi, 3)
    if (estimator !== 'ML') expect(pair.chi).not.toBeCloseTo(b.fit.chi - a.fit.chi, 3)
  })
}

it('根据原有相等约束与固定值判断嵌套，保留全部配对但跳过不适用的差异检验', () => {
  const { comparisons } = compareSem(rows, [
    { ...free, name: 'N', terms: sameN },
    { ...free, name: 'E', terms: sameE },
    { ...free, name: 'both', terms: [...sameE, ...sameN] },
    { ...free, name: 'changed', terms: [...sameE, { lhs: 'N', op: '=~', rhs: 'N2', fixed: 1 }] },
    { ...free, name: 'single', factors: { F: [...N, ...E] } },
  ])
  expect(comparisons).toHaveLength(10)
  const pair = (a: string, b: string) => comparisons.find((r) => r.first === a && r.second === b)
  expect(pair('N', 'E')).toMatchObject({ nested: false, reason: 'equal-df' })
  expect(pair('N', 'both')).toMatchObject({ nested: true, df: 1 })
  expect(pair('N', 'changed')).toMatchObject({ nested: false, reason: 'not-nested' })
  expect(pair('E', 'changed')).toMatchObject({ nested: true, df: 1 })
  expect(pair('N', 'single')).toMatchObject({ nested: false, reason: 'different-structure' })
  for (const result of comparisons.filter((r) => !r.nested)) {
    expect(result.chi).toBeUndefined()
    expect(result.p).toBeUndefined()
  }
})

it('比较前排除样本列、均值结构及估计方法不同的模型', () => {
  for (const model of [{ factors: { N } }, { meanStructure: true }, { estimator: 'MLR' as const }])
    expect(() => compareSem(rows, [free, { ...free, name: 'other', ...model }])).toThrow()
})

it('按零协方差处理正交因子，排除固定方差位于边界的模型差异检验', () => {
  const {
    comparisons: [implicit, explicit],
  } = compareSem(rows, [
    free,
    { ...free, name: 'orthogonal', orthogonal: true },
    { ...free, name: 'zero', terms: [{ lhs: 'E', op: '~~', rhs: 'N', fixed: 0 }] },
  ])
  expect(implicit).toMatchObject({ nested: true, df: 1 })
  expect(implicit.chi).toBe(explicit.chi)
  const {
    comparisons: [boundary],
  } = compareSem(rows, [
    { ...free, factors: { N } },
    {
      ...free,
      name: 'boundary',
      factors: { N },
      terms: [{ lhs: 'N1', op: '~~', rhs: 'N1', fixed: 0 }],
    },
  ])
  expect(boundary).toMatchObject({ nested: true, reason: 'boundary' })
  expect(boundary.p).toBeUndefined()
})

it('MLR 的差异校正或单个模型校正失效时省略检验', () => {
  const data = records(N)
  for (const [start, fixed] of [
    [19, 2],
    [20, 0.2],
  ]) {
    const {
      comparisons: [pair],
    } = compareSem(data.slice(start, start + 15), [
      { factors: { N } },
      { factors: { N }, terms: [{ lhs: 'N', op: '=~', rhs: 'N3', fixed }] },
    ])
    expect(pair).toMatchObject({ nested: true, reason: 'invalid-correction' })
    expect(pair.chi).toBeUndefined()
    expect(pair.p).toBeUndefined()
  }
})
