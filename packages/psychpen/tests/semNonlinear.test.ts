import { compareSem, fitSem, type SemModel } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

import { numericRows } from './datasets'
import reference from './precision/semNonlinear.json'

const rows = numericRows('HS1939', ['x5', 'x6', 'x7']).map(([x, m, y]) => ({ x, m, y }))
const terms = [
  { lhs: 'm', op: '~', rhs: 'x', label: 'a' },
  { lhs: 'y', op: '~', rhs: 'm', label: 'b' },
  { lhs: 'y', op: '~', rhs: 'x', label: 'c' },
] as const
const constraints = { c: 'a*b' }
const defined = { total: 'c + a*b' }

function check(actual: number[], target: number[]) {
  expect(actual).toHaveLength(target.length)
  target.forEach((value, i) => {
    const error = Math.abs(actual[i] - value) / Math.max(1, Math.abs(value))
    expect(error, `${actual[i]} vs ${value}`).toBeLessThanOrEqual(1e-12)
  })
}

for (const estimator of ['ML', 'MLR'] as const) {
  it(`${estimator} 拒绝等价改写和嵌套定义中的恒等约束，保留小量的有效推断`, () => {
    const sample = numericRows('HS1939', ['x4', 'x5', 'x6']).map(([x, m, y]) => ({ x, m, y }))
    const spec = {
      estimator,
      terms,
      constraints,
      defined: { ratio: 'c/b', diff: 'a-ratio', shifted: '1-diff', tiny: 'diff+1e-20*a' },
    }
    const {
      defined: [ratio, diff, shifted, tiny],
      parameters: [a],
      wald,
    } = fitSem(sample, {
      ...spec,
      wald: ['tiny'],
    })
    expect(ratio.estimate).toBeCloseTo(a.estimate, 14)
    expect(diff).toMatchObject({ estimate: 0, se: 0, z: NaN, p: NaN, lower: NaN, upper: NaN })
    expect(shifted).toMatchObject({ estimate: 1, se: 0, p: NaN })
    expect(tiny.estimate / 1e-20).toBeCloseTo(a.estimate, 14)
    expect(tiny.se / 1e-20).toBeCloseTo(a.se, 14)
    expect(wald?.chi).toBeCloseTo(a.z ** 2, 11)
    for (const restrictions of [['a-c/b'], ['diff'], ['b', '1-shifted'], ['c/(a*b)-1']])
      expect(() => fitSem(sample, { ...spec, wald: restrictions })).toThrow(/Wald/)
  })

  it(`${estimator} 约束直接路径等于间接效应，路径、总效应和差异检验符合独立高精度结果`, () => {
    const free = { estimator, terms, defined }
    const {
      models: [base, product, ratio],
      comparisons: [difference],
    } = compareSem(rows, [
      free,
      { ...free, constraints, wald: ['total'] },
      { ...free, constraints: { b: 'c/a' } },
    ])
    expect(base.constraints).toBeUndefined()
    expect(base.fit.df).toBe(0)
    const target = reference[estimator]
    for (const result of [product, ratio]) {
      expect(result.fit.df).toBe(1)
      expect(result.diagnostics.identified).toBe(true)
      expect(result.diagnostics.scores).toBeUndefined()
      expect(result.diagnostics.modifications).toBeUndefined()
      check(
        result.parameters.slice(0, 3).flatMap((t) => [t.estimate, t.se]),
        target.paths,
      )
      const [total] = result.defined
      check([total.estimate, total.se, total.lower, total.upper], target.total)
      check([result.fit.chi, result.fit.p], target.fit)
    }
    const [a, b, c] = product.parameters
    expect(c.estimate).toBe(a.estimate * b.estimate)
    expect(c.estimate).not.toBeCloseTo(base.parameters[2].estimate, 6)
    expect(product.constraints).toEqual([{ label: 'c', expression: 'a*b', estimate: c.estimate }])
    expect(product.wald?.chi).toBeCloseTo(product.defined[0].z ** 2, 12)
    expect(difference).toMatchObject({ nested: true, method: estimator, df: 1 })
    check([Number(difference.chi), Number(difference.p)], target.fit)
  })
}

it('按依赖顺序施加约束，仅在原约束保留时给出差异检验', () => {
  const spec = { estimator: 'ML', terms, constraints } as const
  const chain = { ...spec, constraints: { c: 'a*b', b: 'a/8' } }
  const alternative = { ...chain, constraints: { c: 'a*b + 0.05', b: 'a/8' } }
  const {
    models: [, fit],
    comparisons: [nested, other],
  } = compareSem(rows, [spec, chain, alternative])
  const [a, b, c] = fit.parameters
  expect(b.estimate).toBe(a.estimate / 8)
  expect(c.estimate).toBe(a.estimate * b.estimate)
  expect(c.se).toBeCloseTo((Math.abs(a.estimate) * a.se) / 4, 12)
  expect(nested).toMatchObject({ nested: true, df: 1 })
  expect(other).toMatchObject({ nested: false, reason: 'not-nested' })
  expect(other.chi).toBeUndefined()
})

it('拒绝循环、未知或无效约束，禁止将派生量当作约束输入或检验已施加的约束', () => {
  const bad: SemModel[] = [
    { constraints: { c: 'c-a' } },
    { constraints: { b: 'c/a', c: 'a*b' } },
    { constraints: { c: 'total/2' } },
    { constraints: { bad: 'a*b' } },
    { constraints: { c: 'a/0' } },
    { constraints: { c: 'a ** b' } },
    { constraints: { c: 'a*b' }, terms: [terms[0], terms[1], { ...terms[2], start: 0.1 }] },
    { constraints, wald: ['c - a*b'] },
    { estimator: 'WLSMV', constraints },
    // @ts-expect-error Reject a list supplied through untyped JSON.
    { constraints: [] },
  ]
  for (const spec of bad) expect(() => fitSem(rows, { terms, defined, ...spec })).toThrow()
})
