import { compareSem, fitSem, type SemModel } from 'psychpen/sem'
import { expect, it, vi } from 'vite-plus/test'

import { numericRows } from './datasets'
import reference from './precision/semConstraints.json'

const variables = ['x4', 'x5', 'x6', 'x1']
const rows = numericRows('HS1939', variables).map(([x4, x5, x6, x1]) => ({ x4, x5, x6, x1 }))

function check(actual: (number | undefined)[], target: number[]) {
  expect(actual).toHaveLength(target.length)
  target.forEach((value, i) => {
    const error = Math.abs(Number(actual[i]) - value) / Math.max(1, Math.abs(value))
    expect(error, `${actual[i]} vs ${value}`).toBeLessThanOrEqual(1e-12)
  })
}

const spec = (estimator: 'ML' | 'MLR', equal: boolean): SemModel => ({
  estimator,
  factors: { F: variables },
  name: equal ? 'equal' : 'free',
  terms: [
    { lhs: 'F', op: '=~', rhs: 'x5', label: 'a' },
    { lhs: 'F', op: '=~', rhs: 'x6', label: equal ? 'a' : 'b' },
  ],
  ...(!equal && { defined: { product: 'a*b' }, wald: ['a-b'] }),
})

for (const estimator of ['ML', 'MLR'] as const) {
  it(`${estimator} 的相等载荷、派生参数和嵌套模型检验符合独立高精度参考值`, () => {
    const {
      models: [free, equal],
      comparisons: [difference],
    } = compareSem(rows, [spec(estimator, false), spec(estimator, true)])
    const target = reference[estimator]
    expect([free.n, equal.n, free.fit.df, equal.fit.df]).toEqual([301, 301, 2, 3])
    check([free.fit.chi, equal.fit.chi], target.fit)
    const shared = equal.parameters.filter((term) => term.label === 'a')
    expect(shared).toHaveLength(2)
    for (const { estimate, se } of shared) check([estimate, se], target.loading)
    const [product] = free.defined
    check([product.estimate, product.se, product.lower, product.upper], target.product)
    expect(free.wald?.df).toBe(1)
    check([free.wald?.chi, free.wald?.p], target.wald)
    expect(difference).toMatchObject({ nested: true, method: estimator, df: 1 })
    check([difference.chi, difference.p], target.difference)
    if (estimator === 'ML') {
      const score = equal.diagnostics.scores?.[0]
      expect(score?.df).toBe(1)
      check([score?.chi, score?.p], reference.ML.score)
    } else expect(equal.diagnostics.scores).toBeUndefined()
  })

  it(`${estimator} 固定因子方差后，换算至标记题定标的共享载荷和标准误保持一致`, () => {
    const equal = spec(estimator, true)
    const unit = fitSem(rows, {
      ...equal,
      scaling: 'variance',
      terms: [
        ...(equal.terms ?? []),
        { lhs: 'F', op: '=~', rhs: 'x4', label: 'marker', start: 0.9 },
      ],
      defined: { relative: 'a / marker' },
    })
    const [relative] = unit.defined
    check([relative.estimate, relative.se], reference[estimator].loading)
    check([unit.fit.chi], [reference[estimator].fit[1]])
  })
}

it('MLR 共享参数在 Wasm 和 TypeScript 回退下的稳健标准误与校正检验一致', () => {
  // Repetition activates the score kernel. It multiplies the statistic and information by copies.
  const copies = 18
  const repeated = Array.from({ length: copies }, () => rows).flat()
  const fit = () => compareSem(repeated, [spec('MLR', false), spec('MLR', true)])
  const result = fit()
  try {
    vi.stubGlobal('WebAssembly', undefined)
    expect(fit()).toEqual(result)
  } finally {
    vi.unstubAllGlobals()
  }
  const shared = result.models[1].parameters.find((term) => term.label === 'a')
  check([shared?.estimate, Number(shared?.se) * Math.sqrt(copies)], reference.MLR.loading)
  check([Number(result.comparisons[0].chi) / copies], [reference.MLR.difference[0]])
})
