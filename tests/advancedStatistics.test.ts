import { describe, expect, it } from 'vite-plus/test'

import {
  crossReport,
  frequencyReport,
  spearmanAnalysis,
} from '../src/lib/calculates/categoricalReports'
import { blockReport, moderation } from '../src/lib/calculates/regressionReports'
import { sheetText } from '../src/lib/publication/book'

const rows = Array.from({ length: 36 }, (_, i) => {
  const x = i % 7,
    w = (i * 5) % 13,
    z = Math.sin(i),
    g = String(i % 3)
  const y = 1 + 2 * x - 0.5 * w + 0.2 * x * w + 0.75 * z + Math.cos(2 * i)
  return { x, y, w, z, g }
})

describe('分块回归和调节报告', () => {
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
  })
  it('连续调节含协变量，图表显示三条简单斜率', () => {
    const { chart } = moderation(rows, {
      x: 'x',
      y: 'y',
      w: 'w',
      controls: ['z'],
      kind: 'continuous',
    })
    expect(chart.series).toHaveLength(3)
  })
  it('分类调节标明参照组，切换参照组时图例顺序不变', () => {
    const config = { x: 'x', y: 'y', w: 'g', controls: ['z'], kind: 'categorical' as const }
    const selected = moderation(rows, { ...config, reference: '1' })
    const original = moderation(rows, config)
    expect(selected.report).toContain('以“1”为参照组')
    expect(original.report).toContain('以“0”为参照组')
    for (const { chart } of [selected, original]) {
      expect(chart.series.map((series) => series.name)).toEqual(['0', '1', '2'])
    }
    expect(() => moderation(rows, { ...config, reference: 'missing' })).toThrow('参照组')
  })
})

describe('等级相关与分类数据报告', () => {
  it('等级相关只说明本次检验实际用到的并列秩和多重比较处理', () => {
    const sample = [3, 4, 2, 5, 1, 6].map((b, i) => ({ a: i, b, c: i % 3 }))
    const pair = spearmanAnalysis(sample, { variables: ['a', 'b'] }).report
    expect(pair).toContain('精确置换')
    expect(pair).not.toMatch(/并列|未校正|近似/)
    const multi = spearmanAnalysis(sample, { variables: ['a', 'b', 'c'] }).report
    expect(multi).toContain('并列值取平均秩')
    expect(multi).toContain('p 值未校正')
  })
  it('等级相关对常数列给出明确信息', () => {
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
  it('列联表报告显示加权频数、关联方向及百分比', () => {
    const { report, tables } = crossReport(counts, { row: 'a', column: 'b', count: 'w' })
    expect(report).toContain('10.971')
    expect(report).toContain('-.676')
    expect(report).toContain('90.00%')
    const [header, first, , total] = sheetText(tables[0], true)
      .split('\n')
      .map((line) => line.split('\t'))
    expect(header).toHaveLength(10)
    expect(first).toEqual([
      '甲',
      '1',
      '10',
      String((1 / 12) * 100),
      '5',
      '9',
      '90',
      '75',
      '5',
      '10',
    ])
    expect(total).toEqual(['合计', '12', '', '', '', '12', '', '', '', '24'])
    expect(sheetText(tables[0])).toContain('1 10.00% / 8.33% 期望 5.000')
  })
  it('自定义比例保留零观测类别，拒绝漏填类别或无效权重', () => {
    const expected = [
      { category: '甲', weight: 1 },
      { category: '乙', weight: 2 },
      { category: '丙', weight: 1 },
    ]
    const options = { kind: 'custom' as const, variable: 'a', count: 'w', expected }
    const { report, tables } = frequencyReport(counts, options)
    expect(sheetText(tables[0], true)).toContain('甲\t10\t' + (10 / 24) * 100 + '\t25\t6\t')
    expect(report).toContain('| 丙 | 0 | 0.00% | 25.00% |')
    expect(report).toContain('χ²(2)')
    expect(() => frequencyReport(counts, { ...options, expected: expected.slice(1) })).toThrow(
      '所有观测类别',
    )
    expect(() => frequencyReport([{ a: 1, w: 1.5 }], options)).toThrow('非负整数')
    expect(() => crossReport(counts, { row: 'a', column: 'a' })).toThrow('重复')
  })
})
