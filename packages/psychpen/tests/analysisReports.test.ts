import { describe, expect, it } from 'vite-plus/test'

import {
  LinearRegressionOne,
  LinearRegressionSequential,
  LinearRegressionStandard,
  LinearRegressionStepwise,
  OneWayAnova,
  PeerAnova,
} from '../src/core'

const x = [1, 3, 4, 7, 8, 11, 13, 16]
const y = [2, 2, 5, 9, 5, 14, 10, 17]
const z = [3, 1, 7, 8, 6, 17, 8, 12]

describe('序列回归', () => {
  it('第一个增量以截距模型为基准，各步与 R 的 anova(lm(...), lm(...)) 一致', () => {
    const fit = new LinearRegressionSequential(
      x.map((v, i) => [v, z[i]]),
      y,
    )
    expect(fit.fChanges[0]).toBeCloseTo(30.66524227, 7)
    expect(fit.pChanges[0]).toBeCloseTo(0.001462788386, 9)
    expect(fit.fChanges[1]).toBeCloseTo(8.50693, 5)
    expect(fit.pChanges[1]).toBeCloseTo(0.033142, 5)
  })
  it('后续自变量完全共线时拒绝将未完成的模型当作最终结果', () => {
    expect(
      () =>
        new LinearRegressionSequential(
          x.map((v) => [v, 2 * v]),
          y,
        ),
    ).toThrow('第 2 步')
  })
})

describe('方差分析的数值稳定性', () => {
  const g = [1, 1, 1, 2, 2, 2]
  const a = [0.1, 0.2, 0.3]
  const b = [0.3, 0.2, 0.1]
  it.each(['独立', '配对'])('%s样本在两组小数均值相等时 F = 0，p = 1', (kind) => {
    const model = kind === '独立' ? new OneWayAnova([...a, ...b], g) : new PeerAnova([a, b])
    expect(model.SSb).toBe(0)
    expect(model.f).toBe(0)
    expect(model.p).toBe(1)
    expect(model.scheffe()[0]).toMatchObject({ f: 0, p: 1 })
    expect(model.bonferroni()[0]).toMatchObject({ t: 0, p: 1 })
  })
  it('独立组整体平移后仍与 R 的 aov 结果一致', () => {
    const values = [1, 2, 4, 5, 6, 8]
    const baseline = new OneWayAnova(values, g)
    const shifted = new OneWayAnova(
      values.map((v) => v + 1e8),
      g,
    )
    expect(shifted.f).toBeCloseTo(72 / 7, 12)
    expect(shifted.p).toBeCloseTo(0.032678, 6)
    expect(shifted.SSb).toBeCloseTo(24, 12)
    expect(shifted.SSw).toBeCloseTo(28 / 3, 12)
    expect(shifted.scheffe()[0].f).toBeCloseTo(shifted.f, 12)
    expect(shifted.cohenD).toEqual(baseline.cohenD)
    expect(shifted.scheffe()).toEqual(baseline.scheffe())
    expect(shifted.bonferroni()).toEqual(baseline.bonferroni())
    expect(shifted.tukey()).toEqual(baseline.tukey())
  })
  it('重复测量三水平整体平移后保留被试间变异和小误差，匹配 R aov 的被试内分析', () => {
    const raw = [
      [1, 2, 4],
      [5, 6, 8],
      [8, 9, 10],
    ]
    const baseline = new PeerAnova(raw)
    const shifted = new PeerAnova(raw.map((column) => column.map((v) => v - 1e10)))
    expect(shifted.f).toBeCloseTo(304, 10)
    expect(shifted.SSsubj).toBeCloseTo(98 / 9, 12)
    expect(shifted.SSerror).toBeCloseTo(4 / 9, 12)
    expect(shifted.SSb).toBeCloseTo(608 / 9, 12)
    expect(shifted.cohenD).toEqual(baseline.cohenD)
    expect(shifted.scheffe()).toEqual(baseline.scheffe())
    expect(shifted.bonferroni()).toEqual(baseline.bonferroni())
    expect(shifted.tukey()).toEqual(baseline.tukey())
  })
  it('相同的被试间差异不能因均值除法舍入被误判为误差变异', () => {
    const columns = [
      [1, 2, 4],
      [5, 6, 8],
      [9, 10, 12],
    ]
    expect(() => new PeerAnova(columns)).toThrow('误差均方')
  })
})

describe('线性回归的数值稳定性', () => {
  const times = [1, 2, 4, 5, 6, 8, 9, 10]
  const other = [1, 2, 2, 1, 3, 4, 3, 2]
  const outcome = [1, 3, 2, 4, 7, 5, 8, 8]
  const predictors = times.map((t, i) => [t, other[i]])
  const shifted = times.map((t, i) => [t + 1_700_000_000, other[i]])

  it('一元回归的预测值、标准误和拟合优度不受时间戳平移影响', () => {
    const fit = new LinearRegressionOne(
      shifted.map((row) => row[0]),
      outcome,
    )
    const baseline = new LinearRegressionOne(times, outcome)
    expect(fit.b1).toBeCloseTo(0.7478849407783418, 12)
    expect(fit.SEb1).toBeCloseTo(0.15154297235191574, 12)
    expect(fit.r2).toBeCloseTo(0.8023425820971531, 12)
    expect(fit.p).toBeCloseTo(0.0026166828738934385, 12)
    expect(fit.calc(shifted[0][0])).toEqual(baseline.calc(times[0]))
    expect(fit.SSe).toEqual(baseline.SSe)
  })

  it('正交项没有额外解释量时，分层回归的增量为零', () => {
    const data = [5, 4, 2, 1].map((score, i) => ({ x: i + 1, z: [1, 2, 2, 1][i], y: score }))
    const fit = new LinearRegressionSequential(
      data.map((row) => [row.x, row.z]),
      data.map((row) => row.y),
    )
    expect(fit.fChanges[1]).toBe(0)
    expect(fit.pChanges[1]).toBe(1)
    expect(fit.r2Changes[1]).toBe(0)
  })
  it('前一步已经完全拟合时，序列回归不对舍入误差进行增量检验', () => {
    const fit = new LinearRegressionSequential(
      predictors,
      times.map((v) => 2 * v + 1),
    )
    expect(fit.r2Changes[1]).toBe(0)
    expect(fit.fChanges[1]).toBeNaN()
    expect(fit.pChanges[1]).toBeNaN()
  })
  it('完全拟合时保留必要的预测变量，不用残差舍入误差估计显著性', () => {
    const target = predictors.map(([a, b]) => 3 * a + 2 * b + 1)
    for (const method of ['forward', 'backward', 'both'] as const) {
      const fit = new LinearRegressionStepwise(predictors, target, method)
      expect(fit.selectedVariables).toEqual([0, 1])
      expect(fit.SSe).toBe(0)
      expect(fit.pValues.every(Number.isNaN)).toBe(true)
      expect(fit.calc(predictors[0])).toBeCloseTo(target[0], 12)
    }
    const simple = new LinearRegressionOne(
      times,
      times.map((v) => 3 * v + 1),
    )
    expect(simple.SSe).toBe(0)
    expect(simple.p).toBeNaN()
    target[1] += 1e-9
    const noisy = new LinearRegressionStandard(predictors, target)
    expect(noisy.SSe).toBeGreaterThan(0)
    expect(noisy.p).toBeLessThan(0.001)
  })
  it('自变量高度相关时，序列回归额外加入冗余变量也保持完全拟合', () => {
    const data = [3, 8, 8, 10, 7, 6].map((v, i) => [i + 1, i + 1 + 0.02 * v])
    const fit = new LinearRegressionSequential(
      data,
      data.map(([a]) => 2 * a + 1),
    )
    expect(fit.model.SSe).toBe(0)
    expect(fit.model.coefficients[2]).toBe(0)
    expect(fit.pChanges[1]).toBeNaN()
  })
  it('自变量与因变量正交时，回归平方和为零', () => {
    const fit = new LinearRegressionStandard([[1], [2], [3], [4]], [1, 2, 2, 1])
    expect(fit.SSr).toBe(0)
    expect(fit.F).toBe(0)
    expect(fit.p).toBe(1)
  })
  it('时间戳列平移后，恢复原量纲的截距和标准误，匹配 R lm 与 vcov', () => {
    const baseline = new LinearRegressionStandard(predictors, outcome)
    const fit = new LinearRegressionStandard(shifted, outcome)
    // The intercept variance is entry (1,1) of A vcov(lm(...)) Aᵀ for A = I with A[1,2] = −1.7e9.
    expect(fit.coefficients[0]).toBeCloseTo(-1257534246.0849314, 5)
    expect(fit.standardErrors[0]).toBeCloseTo(347540699.27105868, 5)
    expect(fit.coefficients[1]).toBeCloseTo(0.7397260273972602, 12)
    expect(fit.coefficients[2]).toBeCloseTo(0.0438356164383563, 12)
    expect(fit.standardErrors[1]).toBeCloseTo(0.20443570527317947, 12)
    expect(fit.standardErrors[2]).toBeCloseTo(0.6416155252694884, 12)
    expect(fit.r2).toBeCloseTo(0.8025269317728421, 12)
    expect(fit.p).toBeCloseTo(0.01732884771270323, 12)
    expect(fit.calc(shifted[0])).toBeCloseTo(1.273972602739726, 12)
    expect(fit.tValues.slice(1)).toEqual(baseline.tValues.slice(1))
    expect(fit.pValues.slice(1)).toEqual(baseline.pValues.slice(1))
  })
  it('自变量单位缩小和因变量平移不改变拟合及斜率检验', () => {
    const fit = new LinearRegressionStandard(
      times.map((t, i) => [t / 1e9, other[i]]),
      outcome.map((v) => v + 1e10),
    )
    expect(fit.coefficients[1] / 1e9).toBeCloseTo(0.7397260273972602, 12)
    expect(fit.standardErrors[1] / 1e9).toBeCloseTo(0.20443570527317947, 12)
    expect(fit.pValues[1]).toBeCloseTo(0.015245468240919349, 12)
    expect(fit.r2).toBeCloseTo(0.8025269317728421, 12)
  })
  it('序列回归的增量检验不受时间原点影响', () => {
    const fit = new LinearRegressionSequential(shifted, outcome)
    const baseline = new LinearRegressionSequential(predictors, outcome)
    expect(fit.fChanges).toEqual(baseline.fChanges)
    expect(fit.pChanges).toEqual(baseline.pChanges)
    expect(fit.calc(shifted[0])).toBeCloseTo(1.273972602739726, 12)
  })
  it.each(['forward', 'backward', 'both'] as const)(
    '逐步回归 %s 在时间原点平移后选择相同变量',
    (method) => {
      const fit = new LinearRegressionStepwise(shifted, outcome, method)
      expect(fit.selectedVariables).toEqual([0])
      expect(fit.coefficients[1]).toBeCloseTo(0.7478849407783418, 12)
      expect(fit.pValues[1]).toBeCloseTo(0.0026166828738934385, 12)
      expect(fit.calc(shifted[0])).toBeCloseTo(1.29103214890017, 12)
    },
  )
})
