import { describe, expect, it } from 'vite-plus/test'

import { metricKeys, postHocKeys, regressionKeys } from '../src/lib/calculates/analysisOptions'
import {
  descriptionAnalysis,
  oneWayAnovaReport,
  peerAnovaReport,
  pearsonAnalysis,
} from '../src/lib/calculates/analysisReports'
import { multiLinearAnalysis } from '../src/lib/calculates/multiLinearReport'
import { reportTables as tables } from '../src/lib/reportMarkdown'
import { markBonferroniP } from '../src/lib/utils'

const x = [1, 3, 4, 7, 8, 11, 13, 16]
const y = [2, 2, 5, 9, 5, 14, 10, 17]
const z = [3, 1, 7, 8, 6, 17, 8, 12]
const rows = x.map((value, i) => ({ x: value, y: y[i], z: z[i], group: 1 + Math.floor(i / 2) }))

describe('页面与助手共用的报告', () => {
  it('各列独立排除缺失值，按指定顺序报告全部描述统计量', () => {
    const report = descriptionAnalysis([...rows, { y: -1 }], {
      type: 'peer',
      variables: ['x', 'y'],
      statistic: [...metricKeys],
    }).report
    const [table] = tables(report)
    expect(table.header).toHaveLength(metricKeys.length + 1)
    expect(table.rows[0].map((cell) => cell.replace(/<\/?i>/g, ''))).toEqual([
      'x',
      '8',
      '8',
      '63.000',
      '7.875',
      '7.500',
      '5.194',
      '26.982',
      '3.750',
      '7.500',
      '11.500',
      '(无)',
      '1.000',
      '16.000',
      '15.000',
    ])
    expect(table.rows[1][1]).toBe('9')
  })
  it('分组描述统计排除缺失分组，转义组别，单样本不输出标准差', () => {
    const report = descriptionAnalysis(
      [{ g: '一|班\nA', x: 3 }, { g: '二', x: 10 }, { g: '二', x: 20 }, { x: 0 }, { g: '三' }],
      { type: 'independent', group: 'g', variable: 'x', statistic: ['mean', 'count', 'std'] },
    ).report
    expect(tables(report)[0].rows).toHaveLength(2)
    expect(report).toContain('| 一\\|班 A | <i>3.000</i> | 1 | (无) |')
    expect(report).toContain('| 二 | <i>15.000</i> | 2 | <i>7.071</i> |')
    expect(() =>
      descriptionAnalysis(rows, {
        type: 'independent',
        group: 'x',
        variable: 'x',
        statistic: ['mean'],
      }),
    ).toThrow('不同')
  })
  it('Pearson 矩阵与逐对检验均基于整行完整的记录，区间匹配 R cor.test', () => {
    const report = pearsonAnalysis([...rows, { x: 100, y: -100 }], {
      variable: ['x', 'y', 'z'],
      alpha: 0.1,
    }).report
    const [pairs, matrix] = tables(report)
    expect(pairs.rows).toHaveLength(3)
    expect(pairs.header[4]).toBe('90%置信区间')
    expect(pairs.rows[0][4]).toBe('[<i>.674</i>, <i>.980</i>]')
    expect(pairs.rows[0][7]).toBe('6')
    expect(matrix.rows).toHaveLength(3)
    expect(matrix.rows[0][2]).toBe('<i>.915**</i>')
    expect(matrix.rows[1][1]).toBe(matrix.rows[0][2])
    expect(matrix.rows[1][3]).toBe('<i>.887**</i>')
  })
  it('Pearson 保留三对数据的检验，拒绝重复变量和越界显著性水平', () => {
    expect(
      pearsonAnalysis(rows.slice(0, 3), { variable: ['x', 'y'], alpha: 0.05 }).report,
    ).toContain('需至少四对')
    expect(() => pearsonAnalysis(rows, { variable: ['x', 'x'], alpha: 0.05 })).toThrow('重复')
    expect(() => pearsonAnalysis(rows, { variable: ['x', 'y'], alpha: 1 })).toThrow('显著性水平')
  })
  it('单因素方差分析保留所有事后检验，组对与 R TukeyHSD 一致', () => {
    const report = oneWayAnovaReport([...rows, { x: 100 }, { group: 20 }], {
      value: 'x',
      group: 'group',
      method: [...postHocKeys],
    })
    const [test, details, summary, comparisons] = tables(report)
    expect(test.rows[0].slice(0, 3)).toEqual(['8', '4', '3 / 4'])
    expect(details.rows).toHaveLength(3)
    expect(summary.rows).toHaveLength(4)
    expect(comparisons.rows).toHaveLength(6)
    expect(comparisons.header).toHaveLength(10)
    expect(comparisons.rows[0].slice(0, 3)).toEqual(['1', '2', '<i>-3.500</i>'])
    expect(comparisons.rows[0][7]).toBe('.1500')
    expect(comparisons.rows[0][9]).toBe('<i>.398</i>')
    expect(comparisons.rows[2][9]).toBe('<i>.011*</i>')
    expect(report).toContain('8.013')
    const unbalanced = oneWayAnovaReport(rows.slice(1), {
      value: 'x',
      group: 'group',
      method: ['Tukey'],
    })
    expect(unbalanced).toContain('Tukey–Kramer')
    expect(unbalanced).toContain('.779')
    expect(unbalanced).toContain('12.537')
    expect(tables(unbalanced)[3].rows[0].at(-1)).not.toEqual(tables(unbalanced)[3].rows[5].at(-1))
  })
  it('单因素方差分析按分组描述统计的顺序相减，数值水平 2 在 10 之前', () => {
    const data = rows.map((r) => ({ ...r, group: r.group > 2 ? 10 : 2 }))
    const [, , summary, comparisons] = tables(
      oneWayAnovaReport(data, { value: 'x', group: 'group' }),
    )
    expect(summary.rows.map((row) => row[0])).toEqual(['2', '10'])
    expect(comparisons.rows[0].slice(0, 3)).toEqual(['2', '10', '<i>-8.250</i>'])
  })
  it('重复测量使用完整被试数而非总观测数，误差项为 MSerror', () => {
    const report = peerAnovaReport([...rows, { x: -10, y: 123 }], {
      value: ['x', 'y', 'z'],
      method: ['Bonferroni'],
    })
    const [test, details, summary, comparisons] = tables(report)
    expect(test.rows[0].slice(0, 5)).toEqual(['8', '3', '2 / 14', '<i>.029</i>', '<i>.971</i>'])
    expect(details.rows).toHaveLength(5)
    expect(summary.rows).toHaveLength(3)
    expect(comparisons.rows).toHaveLength(3)
    expect(comparisons.header).toHaveLength(6)
    expect(report).toContain('误差均方 MS<sub>error</sub>')
  })
  it('Bonferroni 原始 p 值接近一时不会变成零，极小 p 值保留有效数字', () => {
    expect(markBonferroniP(0.999999, 0.01)).toBe('1')
    expect(markBonferroniP(0.00000123, 0.01)).toContain('1.230e-6')
    expect(markBonferroniP(0.25, 0.01, false)).toBe('0.2500')
  })
  it('方差分析拒绝无效模型，不报告缺乏误差变异的结果', () => {
    expect(() => oneWayAnovaReport(rows, { value: 'x', group: 'x' })).toThrow('相同')
    expect(() => oneWayAnovaReport(rows.slice(0, 2), { value: 'x', group: 'group' })).toThrow(
      '两个有效水平',
    )
    expect(() => oneWayAnovaReport(rows, { value: 'y', group: 'x' })).toThrow('自由度不足')
    expect(() => peerAnovaReport(rows, { value: ['x', 'x'] })).toThrow('重复')
    expect(() => peerAnovaReport(rows.slice(0, 1), { value: ['x', 'y'] })).toThrow('两名被试')
    expect(() =>
      peerAnovaReport(rows.slice(0, 2), { value: ['x', 'y'], method: ['Tukey'] }),
    ).toThrow('Tukey')
    expect(() =>
      peerAnovaReport(
        rows.map((r) => ({ ...r, k: r.x + 1 })),
        { value: ['x', 'k'] },
      ),
    ).toThrow('误差均方')
  })
  it('误选高基数分组或大量变量时，构建完整矩阵与比较表前给出提示', () => {
    const columns = Array.from({ length: 142 }, (_, i) => '列' + i)
    const data = columns.map((g, i) => ({ g, x: i }))
    expect(() => pearsonAnalysis(rows, { variable: columns, alpha: 0.05 })).toThrow('10000 对')
    expect(() => oneWayAnovaReport(data, { value: 'x', group: 'g' })).toThrow('10000 对')
    expect(() => peerAnovaReport(rows, { value: columns })).toThrow('10000 对')
  })
  it.each(regressionKeys)('多元回归 %s 使用完整样本并输出模型、检验及描述统计', (method) => {
    const output = multiLinearAnalysis([...rows, { x: 100, y: -100 }], {
      x: ['x', 'z'],
      y: 'y',
      method,
    })
    const { report } = output
    expect(report).toContain('8 条完整记录')
    expect(report).toContain('b1 = b2 = 0')
    expect(report).toContain('<i>38.770***</i>')
    expect(report).toContain('<i>-.772</i>')
    expect(report).toContain('<i>.607</i>')
    expect(report).toContain('<i>.516</i>')
    expect(report).not.toMatch(/NaN|undefined|Infinity|已剔除/)
    const [summary, diagnostics] = report.split('## 最终模型诊断')
    const blocks = tables(summary)
    expect(blocks).toHaveLength(method === 'sequence' ? 4 : 3)
    expect(tables(diagnostics)).toHaveLength(3)
    expect(output.tables.slice(-3).map((t) => t.title)).toEqual([
      '最终模型回归系数',
      'HC3 异方差稳健推断',
      '影响点诊断',
    ])
    expect(output.chart?.title).toBe('残差图')
    if (method === 'sequence') {
      expect(blocks[0].rows[0][7]).toBe('<i>30.665**</i>')
      expect(blocks[0].rows[1][7]).toBe('<i>8.507*</i>')
    }
  })
  it('逐步回归没有入选变量时只报告截距，不虚构斜率检验', () => {
    const data = [1, 3, 2, 2, 3, 1].map((v, i) => ({ x: i, y: v }))
    const report = multiLinearAnalysis(data, { x: ['x'], y: 'y', method: 'stepwise-fwd' }).report
    expect(report).toContain('最终模型仅含截距')
    expect(report).not.toMatch(/F =|NaN|undefined|Infinity|b1/)
    expect(report).toContain('| 回归 (R) | 0 | <i>.000</i> | — |')
  })
  it('多元回归检查重复列、残差自由度与变量变异', () => {
    const config = { x: ['x', 'z'], y: 'y', method: 'standard' as const }
    expect(() => multiLinearAnalysis(rows, { ...config, x: ['x', 'y'] })).toThrow('重复')
    expect(() => multiLinearAnalysis(rows.slice(0, 3), config)).toThrow('自由度不足')
    expect(() =>
      multiLinearAnalysis(
        rows.map((r) => ({ ...r, z: 1 })),
        config,
      ),
    ).toThrow('变异')
  })
  it('向后剔除遇到完全共线时报告错误，不会自动切换成向前选择', () => {
    const data = rows.map((r) => ({ ...r, twin: 2 * r.x }))
    expect(() =>
      multiLinearAnalysis(data, { x: ['x', 'twin'], y: 'y', method: 'standard' }),
    ).toThrow('共线性')
    expect(() =>
      multiLinearAnalysis(data, { x: ['x', 'twin'], y: 'y', method: 'stepwise-bwd' }),
    ).toThrow('向后剔除')
    expect(
      multiLinearAnalysis(data, { x: ['x', 'twin'], y: 'y', method: 'stepwise-fwd' }).report,
    ).toContain('向前选择')
  })
})

describe('方差分析报告', () => {
  it('方差分析拒绝仅有舍入误差的变异，同时保留真实的小变异', () => {
    const paired = [
      { x: 0.1, y: 0.2 },
      { x: 0.2, y: 0.3 },
      { x: 0.3, y: 0.4 },
    ]
    expect(() => peerAnovaReport(paired, { value: ['x', 'y'] })).toThrow('误差均方')
    const independent = [0.3, 0.1 + 0.2, 0.6, 0.2 + 0.4].map((v, i) => ({ v, g: i < 2 ? 1 : 2 }))
    expect(() => oneWayAnovaReport(independent, { value: 'v', group: 'g' })).toThrow('误差均方')
    paired[2].y += 1e-10
    expect(peerAnovaReport(paired, { value: ['x', 'y'] })).toContain('重复测量方差分析')
    independent[3].v += 1e-10
    expect(oneWayAnovaReport(independent, { value: 'v', group: 'g' })).toContain('单因素方差分析')
  })
})

describe('线性回归报告', () => {
  const times = [1, 2, 4, 5, 6, 8, 9, 10]
  const other = [1, 2, 2, 1, 3, 4, 3, 2]
  const outcome = [1, 3, 2, 4, 7, 5, 8, 8]
  it('正交项没有额外解释量时，分层回归的增量为零', () => {
    const data = [5, 4, 2, 1].map((score, i) => ({ x: i + 1, z: [1, 2, 2, 1][i], y: score }))
    const report = multiLinearAnalysis(data, { x: ['x', 'z'], y: 'y', method: 'sequence' }).report
    expect(tables(report)[0].rows[1].slice(-2)).toEqual(['<i>.000</i>', '<i>1</i>'])
  })
  it.each(regressionKeys)('完全拟合时 %s 不会将舍入产生的微小斜率标为显著', (method) => {
    const data = [3, 8, 8, 10, 7, 6].map((v, i) => ({ x: i + 1, z: v, y: 2 * (i + 1) + 1 }))
    const report = multiLinearAnalysis(data, { x: ['x', 'z'], y: 'y', method }).report
    expect(report).toContain('完全拟合')
    expect(report).not.toMatch(/\.046|\*|NaN|Infinity/)
    if (method.startsWith('stepwise')) {
      expect(report).toContain('z (已剔除)')
      expect(report).not.toContain('b2')
    } else {
      expect(report).toContain('b2 (z)')
    }
  })
  it('自变量量纲很大时，方程和表格都保留非零的小斜率及标准误', () => {
    const data = times.map((v, i) => ({ x: v * 1e9, z: other[i], y: outcome[i] }))
    const report = multiLinearAnalysis(data, { x: ['x', 'z'], y: 'y', method: 'sequence' }).report
    const slope = Number(report.match(/\+ ([\d.e-]+) × x1/)?.[1])
    expect(slope * 1e9).toBeCloseTo(0.7397260273972602, 12)
    expect(report).toContain('b1 = <i>7.397e-10</i>')
    expect(report).toContain('| b1 (x) | <i>7.397e-10</i> | <i>2.044e-10</i> |')
  })
})
