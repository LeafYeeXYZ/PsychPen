import { describe, expect, it } from 'vite-plus/test'

import { mediationPaths } from '../packages/psychpen/src/core/mediation/paths'
import { fisherExact, ranks, spearman } from '../packages/psychpen/src/core/nonparam/rank'
import { LinearRegressionSequential } from '../packages/psychpen/src/core/regression/linear'
import {
  crossReport,
  frequencyReport,
  spearmanAnalysis,
} from '../src/lib/calculates/categoricalReports'
import { blockReport, moderation } from '../src/lib/calculates/regressionReports'

const rows = Array.from({ length: 36 }, (_, i) => {
  const x = i % 7,
    w = (i * 5) % 13,
    z = Math.sin(i),
    g = String(i % 3)
  const y = 1 + 2 * x - 0.5 * w + 0.2 * x * w + 0.75 * z + Math.cos(2 * i)
  return { x, y, w, z, g }
})

describe('分块回归和调节（参考 R lm 嵌套比较与重定中心结果）', () => {
  it('同一步纳入两列时同时改变分子自由度与增量概率', () => {
    const model = new LinearRegressionSequential(
      rows.map(({ x, w, z }) => [x, w, z]),
      rows.map(({ y }) => y),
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
  it('所有区块使用同一批完整样本，图形保留原量纲残差', () => {
    const { report, chart } = blockReport([...rows, { x: 10000, y: -50 }], {
      blocks: [['x'], ['w', 'z']],
      y: 'y',
    })
    expect(report).toContain('纳入 36 条完整记录')
    expect(report).toContain('半偏相关')
    expect(report).toContain('VIF')
    expect(chart.series[0].data).toHaveLength(36)
    expect(report).not.toMatch(/undefined|NaN|Infinity/)
    expect(() => blockReport(rows, { blocks: [['x'], ['w', 'x']], y: 'y' })).toThrow('重复')
    expect(() => blockReport(rows, { blocks: [[]], y: 'y' })).toThrow('区块')
    expect(() => new LinearRegressionSequential([[1], [2], [4]], [4, 7, 12], [2])).toThrow('区块')
  })
  it('连续调节含协变量，三个斜率与标准误包括交互项协方差', () => {
    const { slopes, chart } = moderation(rows, {
      x: 'x',
      y: 'y',
      w: 'w',
      controls: ['z'],
      kind: 'continuous',
    })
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
    expect(chart.series).toHaveLength(3)
  })
  it('三分类调节可换参照组，简单斜率和联合检验不变', () => {
    const config = { x: 'x', y: 'y', w: 'g', controls: ['z'], kind: 'categorical' as const }
    const a = moderation(rows, { ...config, reference: '1' })
    const b = moderation(rows, config)
    expect(a.fit.pChanges[2]).toBeCloseTo(0.6529, 4)
    expect(a.fit.model.coefficients[2]).toBeCloseTo(2.908516953, 8)
    expect(a.slopes[2].se).toBeCloseTo(0.2321619451, 9)
    a.slopes.forEach(({ b: slope }, i) => {
      expect(slope).toBeCloseTo([2.855166821, 2.908516953, 3.137908161][i], 8)
      expect(slope).toBeCloseTo(b.slopes[i].b, 10)
    })
    expect(() => moderation(rows, { ...config, reference: 'missing' })).toThrow('参照组')
  })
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
  it('等级相关只说明本次检验实际用到的并列秩和多重比较处理', () => {
    const sample = [3, 4, 2, 5, 1, 6].map((b, i) => ({ a: i, b, c: i % 3 }))
    const pair = spearmanAnalysis(sample, { variables: ['a', 'b'] }).report
    expect(pair).toContain('精确置换')
    expect(pair).not.toMatch(/并列|未校正|近似/)
    const multi = spearmanAnalysis(sample, { variables: ['a', 'b', 'c'] }).report
    expect(multi).toContain('并列值取平均秩')
    expect(multi).toContain('p 值未校正')
  })
  it('并列值使用平均秩和 t 近似，常数列给出明确信息', () => {
    const a = ranks([1, 1, 3, 2, 5, 6])
    expect(a.values).toEqual([1.5, 1.5, 4, 3, 5, 6])
    const test = spearman(a, ranks([4, 1, 5, 6, 10, 9]))
    expect(test.exact).toBe(false)
    expect(test.rho).toBeCloseTo(0.8696566, 7)
    expect(test.p).toBeCloseTo(0.02438, 5)
    expect(() =>
      spearmanAnalysis(
        rows.map((r) => ({ ...r, c: 1 })),
        { variables: ['x', 'c'] },
      ),
    ).toThrow('常数')
  })
  const counts = [
    { a: '甲', b: 1, w: 1 },
    { a: '甲', b: 2, w: 9 },
    { a: '乙', b: 1, w: 11 },
    { a: '乙', b: 2, w: 3 },
  ]
  it('列联表支持频数列、正负方向及固定边际双侧 Fisher', () => {
    const report = crossReport(counts, { row: 'a', column: 'b', count: 'w' })
    expect(report).toContain('10.971')
    expect(report).toContain('-.676')
    expect(report).toContain('90.00%')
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
  it('自定义比例保留零观测类别，拒绝漏填类别或无效权重', () => {
    const expected = [
      { category: '甲', weight: 1 },
      { category: '乙', weight: 2 },
      { category: '丙', weight: 1 },
    ]
    const options = { kind: 'custom' as const, variable: 'a', count: 'w', expected }
    const report = frequencyReport(counts, options)
    expect(report).toContain('| 丙 | 0 | 0.00% | 25.00% |')
    expect(report).toContain('χ²(2)')
    expect(() => frequencyReport(counts, { ...options, expected: expected.slice(1) })).toThrow(
      '所有观测类别',
    )
    expect(() => frequencyReport([{ a: 1, w: 1.5 }], options)).toThrow('非负整数')
    expect(() => crossReport(counts, { row: 'a', column: 'a' })).toThrow('重复')
  })
})
