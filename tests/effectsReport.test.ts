import { afterEach, expect, it } from 'vite-plus/test'

import { effectsReport, powerFromEffects, type EffectsOptions } from '../src/lib/calculates/effects'
import { powerReport } from '../src/lib/calculates/power'
import { setLanguage } from '../src/lib/locale'
import { sheetText } from '../src/lib/publication/book'

const signal = new AbortController().signal
const groups = {
  kind: 'independent',
  difference: -1,
  nA: 29,
  nB: 31,
  sdA: 2,
  sdB: 4,
  alpha: 0.1,
} as const
const model = { kind: 'anova', n: 60, df1: 2, df2: 57, fStatistic: 3 } as const

function planning(v: EffectsOptions) {
  return powerFromEffects(v, effectsReport([], v, signal).tables[0])
}

afterEach(() => setLanguage('zh'))

it('两组标准差相同时将精确的效应量带入样本量规划', () => {
  const input = planning({ ...groups, difference: 5, sdA: 10, sdB: 10, nA: 30, nB: 30 })
  expect(input).toEqual({ kind: 'independent', effect: 0.5 })
})

it('按控制组和合并标准差区分估计对象，未舍入值可复制及用于样本量规划', async () => {
  const {
    report,
    tables: [table],
  } = effectsReport([], groups, signal)
  expect(report).toContain('90% 置信区间')
  expect(report).toContain('对照组 B')
  expect(report).toContain('正态近似')
  expect(report).toContain('合并标准差')
  const d = -1 / Math.sqrt((28 * 4 + 30 * 16) / 58)
  expect(table.rows[0][1]).toMatchObject({ kind: 'estimate', value: expect.closeTo(d, 14) })
  expect(table.rows[0][2]).toEqual(table.rows[1][2])
  expect(table.rows[2][1]).toMatchObject({ value: -0.25 })
  const cells = sheetText(table, true).split('\n')[1].split('\t')
  expect(cells).toHaveLength(4)
  expect(Number(cells[1])).toBeCloseTo(d, 14)
  const input = powerFromEffects(groups, table)
  expect(input).toEqual({ kind: 'independent', effect: Math.abs(Number(cells[1])) })
  const plan = await powerReport(
    [],
    { kind: 'independent', mode: 'size', alpha: 0.05, target: 0.8, ...input },
    signal,
  )
  expect(plan).toContain('建议招募')
})

it('传递组数和新增预测变量数，排除非单因素效应和超出范围的设计', () => {
  expect(planning(model)).toEqual({
    kind: 'anova',
    groups: 3,
    effect: expect.closeTo(Math.sqrt(6 / 57), 14),
  })
  expect(planning({ ...model, n: 63 })).toBeUndefined()
  expect(planning({ ...model, n: 63, kind: 'regression' })).toEqual({
    kind: 'regression',
    predictors: 5,
    tested: 2,
    effect: expect.closeTo(6 / 57, 14),
  })
  expect(planning({ ...model, n: 600, kind: 'regression' })).toBeUndefined()
  expect(planning({ kind: 'paired', n: 10, sd: 3, difference: -2 })).toEqual({
    kind: 'paired',
    effect: 2 / 3,
  })
  expect(planning({ kind: 'correlation', n: 32, r: -0.8 })).toEqual({
    kind: 'correlation',
    effect: 0.8,
  })
  expect(planning({ kind: 'correlation', n: 32, r: -1 })).toBeUndefined()
  expect(planning({ kind: 'one', n: 10, sd: 3, difference: 0 })).toBeUndefined()
})

it('换算只给点估计，区分点二列相关和 Pearson 相关，保留未知设计参数为空', () => {
  const convert = { kind: 'convert', from: 'eta2', value: 0.2 } as const
  const {
    tables: [table],
  } = effectsReport([], convert, signal)
  expect(table.headers).toHaveLength(2)
  expect(powerFromEffects(convert, table)).toBeUndefined()
  expect(powerFromEffects(convert, table, 'anova')).toStrictEqual({
    kind: 'anova',
    effect: 0.5,
    groups: undefined,
  })
  expect(powerFromEffects(convert, table, 'regression')).toStrictEqual({
    kind: 'regression',
    effect: 0.25,
    predictors: undefined,
    tested: undefined,
  })
  const pb = { ...convert, from: 'r', nA: 20, nB: 20, value: -0.4 } as const
  const result = effectsReport([], pb, signal)
  expect(result.report).toContain('点二列相关')
  expect(powerFromEffects(pb, result.tables[0])).toMatchObject({
    kind: 'independent',
    effect: expect.closeTo(0.4 * Math.sqrt(3.8 / 0.84), 14),
  })
  expect(() => effectsReport([], { ...pb, nB: undefined }, signal)).toThrow()
})

it('边界和缺失区间有说明，英文结果不混入中文', () => {
  setLanguage('en')
  for (const [v, note] of [
    [{ ...groups, sdB: 0 }, 'Glass’s Δ is undefined'],
    [{ kind: 'one', n: 2, difference: 1, sd: 1 }, 'Hedges’ g is undefined'],
    [{ kind: 'correlation', n: 3, r: 0.5 }, 'Fisher z'],
    [{ ...model, fStatistic: 0 }, 'unavailable interval'],
  ] as const) {
    const { report } = effectsReport([], v, signal)
    expect(report).toContain(note)
    expect(report).not.toMatch(/\p{Script=Han}/u)
  }
  expect(() => effectsReport([], groups, AbortSignal.abort())).toThrow()
})
