import { effectSize, type EffectEstimate, type EffectSizeOptions } from 'psychpen/effects'
import { expect, it } from 'vite-plus/test'

import reference from './precision/effects.json'

function check(actual: number[], expected: number[]) {
  expect(actual).toHaveLength(expected.length)
  expected.forEach((x, i) =>
    expect(Math.abs(actual[i] - x) / Math.max(1, Math.abs(x))).toBeLessThanOrEqual(1e-12),
  )
}

function values(effect: EffectEstimate) {
  return [effect.value, ...(effect.ci ?? [])]
}

const independent = { kind: 'independent', difference: 1.5, sdA: 3, sdB: 1, nA: 15, nB: 9 } as const
const anova = { kind: 'anova', fStatistic: 4.5, df1: 3, df2: 20, n: 24 } as const

it('两组样本量不等时按自由度合并方差，Glass Δ 使用对照组的标准差', () => {
  const [d, g, glass] = effectSize(independent)
  expect([d.measure, g.measure, glass.measure]).toEqual(['d', 'g', 'glass'])
  check([...values(d), g.value, ...values(glass)], reference.independent)
  expect(d.method).toBe('noncentralT')
  expect(g.ci).toEqual(d.ci)
  expect(glass.method).toBe('normal')
  const reversed = effectSize({ ...independent, difference: -1.5, sdA: 1, sdB: 3, nA: 9, nB: 15 })
  expect(reversed[0].ci).toEqual(d.ci?.map((x) => -x).toReversed())
  expect(reversed[2].value).toBe(-0.5)
  expect(effectSize({ ...independent, sdB: 0 }).map((x) => x.measure)).toEqual(['d', 'g'])
})

it('配对 dz 与对差值做单样本分析的 d 估计同一参数，自由度为 1 时省略 g', () => {
  const options = { kind: 'paired', difference: -0.5, sd: 2, n: 21 } as const
  const [dz, g] = effectSize(options)
  expect(dz.measure).toBe('dz')
  check([...values(dz), g.value], reference.paired)
  expect(effectSize({ ...options, kind: 'one' })[0]).toEqual({ ...dz, measure: 'd' })
  const tiny = effectSize({ ...options, n: 2, difference: 0, alpha: 0.1 })
  expect(tiny).toHaveLength(1)
  check(values(tiny[0]), [0, -1.6448536269514726 / Math.SQRT2, 1.6448536269514726 / Math.SQRT2])
  const large = effectSize({ ...options, n: 1_000_001, difference: 1 })
  check([large[1].value], [0.4999996249998906])
  expect(large[0].ci?.[0]).toBeLessThan(0.5)
  expect(large[0].ci?.[1]).toBeGreaterThan(0.5)
})

it('非中心 F 反演按总样本量换算，含其他项时仅报告偏效应', () => {
  const [eta, omega, partial, f] = effectSize(anova)
  expect(eta.method).toBe('noncentralF')
  expect(omega.ci).toEqual(eta.ci)
  expect(partial).toEqual({ ...eta, measure: 'partialEta2' })
  check([...values(eta), omega.value, ...values(f)], reference.anova)
  const term = effectSize({ ...anova, n: 30 })
  expect(term.map((x) => x.measure)).toEqual(['partialEta2', 'f'])
  const [f2] = effectSize({ ...anova, n: 30, kind: 'regression' })
  check(values(f2), reference.regression)
  check(
    values(term[1]).map((x) => x * x),
    values(f2),
  )
  check(
    values(term[0]).map((x) => x / (1 - x)),
    values(f2),
  )
})

it('对极小的双侧显著性水平分别反演两侧尾概率', () => {
  const alpha = 1e-12
  const [d] = effectSize({ kind: 'one', difference: 0.25, sd: 1, n: 21, alpha })
  const [f2] = effectSize({ ...anova, kind: 'regression', n: 30, alpha })
  check([...(d.ci ?? []), f2.ci?.[1] ?? NaN], reference.extreme)
})

it('保留负 ω²，区分下限为零和区间无解', () => {
  const small = effectSize({ ...anova, fStatistic: 0.5 })
  expect(small[1].value).toBeLessThan(0)
  expect(small[0].ci?.[0]).toBe(0)
  expect(small[0].ci?.[1]).toBeGreaterThan(0)
  for (const fStatistic of [0, 1e-6, 1e100]) {
    for (const effect of effectSize({ ...anova, fStatistic })) {
      expect(effect.ci).toBeUndefined()
      expect(effect.method).toBe('none')
    }
  }
})

it('Pearson r 用 Fisher 区间，完全相关和仅有三对时省略区间', () => {
  const [pearson] = effectSize({ kind: 'correlation', r: 0.625, n: 30 })
  expect(pearson.method).toBe('fisher')
  check(values(pearson), reference.pearson)
  for (const [r, n] of [
    [-1, 5],
    [1, 5],
    [0.3, 3],
  ]) {
    expect(effectSize({ kind: 'correlation', r, n })).toEqual([
      { measure: 'r', value: r, method: 'none' },
    ])
  }
})

it('按实际样本比例换算点二列相关，按相同误差项换算方差解释比例', () => {
  const options = { kind: 'convert', nA: 6, nB: 4 } as const
  const signed = effectSize({ ...options, from: 'd', value: -1.5 })
  const r = -1.5 / Math.sqrt(1.5 ** 2 + 8 * (1 / 6 + 1 / 4))
  check([signed[2].value], [r])
  check(
    effectSize({ ...options, from: 'r', value: r }).map((x) => x.value),
    signed.map((x) => x.value),
  )
  for (const [from, value] of [
    ['eta2', 0.2],
    ['f', 0.5],
    ['f2', 0.25],
  ] as const) {
    const result = effectSize({ kind: 'convert', from, value })
    expect(result.every((x) => x.method === 'none')).toBe(true)
    check(
      result.map((x) => x.value),
      [0.2, 0.5, 0.25],
    )
  }
})

it('拒绝缺失的转换条件、错误的自由度、无效计数和零分母', () => {
  for (const options of [
    { ...independent, alpha: 1 },
    { ...independent, alpha: 0 },
    { ...independent, sdA: -1 },
    { ...independent, sdA: 0, sdB: 0 },
    { ...independent, nA: 1 },
    { ...independent, nB: 2.5 },
    { ...independent, difference: Infinity },
    { kind: 'paired', sd: 0, n: 5, difference: 0.5 },
    { ...anova, n: 23 },
    { ...anova, df2: 19.5 },
    { ...anova, df1: 0 },
    { ...anova, fStatistic: -1 },
    { kind: 'correlation', r: 1.01, n: 4 },
    { kind: 'correlation', r: 0, n: 2 },
    { kind: 'convert', from: 'd', value: 0.25 },
    { kind: 'convert', from: 'r', value: -1, nA: 5, nB: 4 },
    { kind: 'convert', from: 'eta2', value: 1 },
    { kind: 'convert', from: 'f2', value: -0.2 },
  ] satisfies EffectSizeOptions[])
    expect(() => effectSize(options)).toThrow()
})
