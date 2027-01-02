import { describe, expect, it } from 'vite-plus/test'

import { mediationPaths } from '../src/core/mediation/paths'
import { fisherExact, ranks, spearman } from '../src/core/nonparam/rank'
import { LinearRegressionSequential, moderation } from '../src/regression'

const rows = Array.from({ length: 36 }, (_, i) => {
  const x = i % 7,
    w = (i * 5) % 13,
    z = Math.sin(i),
    g = i % 3
  const y = 1 + 2 * x - 0.5 * w + 0.2 * x * w + 0.75 * z + Math.cos(2 * i)
  return { x, y, w, z, g }
})

const x = rows.map((r) => r.x)
const y = rows.map((r) => r.y)
const controls = [rows.map((r) => r.z)]
const contrast = (bit: number) => Array.from({ length: 64 }, (_, i) => (i & bit ? 1 : -1))

describe('分块回归和调节（参考 R lm 嵌套比较与重定中心结果）', () => {
  it('同一步纳入两列时同时改变分子自由度与增量概率', () => {
    const model = new LinearRegressionSequential(
      rows.map((r) => [r.x, r.w, r.z]),
      y,
      [1, 2],
    )
    expect(model.models).toHaveLength(2)
    expect(model.model.dfE).toBe(32)
    expect(model.fChanges[1]).toBeCloseTo(0.6763, 4)
    expect(model.pChanges[1]).toBeCloseTo(0.5156, 4)
    expect(model.model.vif[1]).toBeCloseTo(1.058736329, 8)
    expect(model.model.coefficients[3]).toBeCloseTo(0.35480387492, 9)
    expect(model.model.slopeCovariance[1][1]).toBeCloseTo(0.07095689124 ** 2, 10)
  })
  it('拒绝与自变量列数不符的区块大小', () => {
    expect(() => new LinearRegressionSequential([[1], [2], [4]], [4, 7, 12], [2])).toThrow('区块')
  })
  it('连续调节含协变量，三个斜率与标准误包括交互项协方差', () => {
    const { slopes } = moderation(
      x,
      rows.map((r) => r.w),
      y,
      { controls },
    )
    const expected = [
      [2.46563656368, 0.07609594925],
      [3.13400862842, 0.06138427728],
      [3.80238069317, 0.09721607342],
    ]
    slopes.forEach(({ b, se, low, high }, i) => {
      expect(b).toBeCloseTo(expected[i][0], 9)
      expect(se).toBeCloseTo(expected[i][1], 9)
      expect(low).toBeLessThan(b)
      expect(high).toBeGreaterThan(b)
    })
  })
  it.each([1, 1e-90, 1e80])('因变量乘以 %d，Johnson–Neyman 区间不变', (unit) => {
    const predictor = contrast(1)
    const w = contrast(2)
    const outcome = contrast(4).map((e, i) => unit * (predictor[i] * w[i] + 0.5 * e))
    const { regions, slopes } = moderation(predictor, w, outcome, { points: [-1, 0, 1] })
    // On this orthogonal design t(W)² = 240 W² / (1 + W²), with 60 residual df.
    const critical = 2.00029782201426
    const bound = critical / Math.sqrt(240 - critical ** 2)
    expect(regions?.borders).toEqual([expect.closeTo(-bound, 13), expect.closeTo(bound, 13)])
    expect(regions?.sections.map((v) => v.significant)).toEqual([true, false, true])
    expect(slopes[1].p).toBeCloseTo(1, 14)
  })
  it('三分类调节可换参照组，简单斜率和联合检验不变', () => {
    const g = rows.map((r) => r.g)
    const a = moderation(x, g, y, { controls, categorical: true, reference: 1 })
    const b = moderation(x, g, y, { controls, categorical: true })
    expect(a.fit.pChanges[2]).toBeCloseTo(0.6529, 4)
    expect(a.fit.model.coefficients[2]).toBeCloseTo(2.908516953, 8)
    expect(a.slopes[2].se).toBeCloseTo(0.2321619451, 9)
    a.slopes.forEach(({ b: slope }, i) => {
      expect(slope).toBeCloseTo([2.855166821, 2.908516953, 3.137908161][i], 8)
      expect(slope).toBeCloseTo(b.slopes[i].b, 10)
    })
  })
})

describe('中介路径', () => {
  it('链式枚举全部保持顺序的路径，并行中介只连接 X 和 Y', () => {
    const serial = mediationPaths(3, 2, true)
    expect(serial.routes).toHaveLength(7)
    expect(serial.routes).toContainEqual([0, 1, 3, 4])
    expect(serial.routes).toContainEqual([0, 1, 2, 3, 4])
    expect(serial.edges).toContainEqual([6, 2])
    expect(mediationPaths(3, 2, false).routes).toEqual([
      [0, 1, 4],
      [0, 2, 4],
      [0, 3, 4],
    ])
  })
})

describe('等级相关与分类数据（参考 R stats）', () => {
  it('无并列小样本使用置换分布，完全负相关仍有非零 p', () => {
    const base = ranks([1, 2, 3, 4, 5, 6])
    expect(spearman(base, ranks([1, 2, 4, 3, 5, 6])).p).toBeCloseTo(1 / 60, 12)
    expect(spearman(base, ranks([6, 5, 4, 3, 2, 1])).p).toBeCloseTo(2 / 720, 12)
  })
  it('并列值使用平均秩和 t 近似', () => {
    const a = ranks([1, 1, 3, 2, 5, 6])
    expect(a.values).toEqual([1.5, 1.5, 4, 3, 5, 6])
    const test = spearman(a, ranks([4, 1, 5, 6, 10, 9]))
    expect(test.exact).toBe(false)
    expect(test.rho).toBeCloseTo(0.8696566, 7)
    expect(test.p).toBeCloseTo(0.02438, 5)
  })
  it('固定边际双侧 Fisher 精确检验', () => {
    expect(
      fisherExact([
        [1, 9],
        [11, 3],
      ]),
    ).toBeCloseTo(0.00275945618522, 12)
    expect(
      fisherExact([
        [0, 2],
        [2, 0],
      ]),
    ).toBeCloseTo(1 / 3, 12)
    expect(
      fisherExact([
        [10000, 10000],
        [10000, 10000],
      ]),
    ).toBe(1)
    expect(
      fisherExact([
        [0, 1000000000],
        [1000000000, 0],
      ]),
    ).toBe(0)
  })
})
