import { readFileSync } from 'node:fs'

import {
  boxSummary,
  densityCurve,
  histogram,
  likertSummary,
  meanError,
  quantilePairs,
} from 'psychpen/descriptive'
import { fitTrend, LinearRegressionOne } from 'psychpen/regression'
import { describe, expect, it } from 'vite-plus/test'

import { PLOTS_SUB_PAGES_LABELS as P } from '../src/hooks/useNav'
import { drawPlot } from '../src/lib/plots/draw'
import { normalAxis, normalizePlotPage } from '../src/lib/plots/options'
import { scale } from '../src/lib/plots/paper'
import { plotSchema, type PlotSpec } from '../src/lib/plots/schema'
import { reportFigure } from '../src/lib/publication/chart'
import type { DataRow, Variable } from '../src/types'

const [headers, ...input] = readFileSync('public/practice.csv', 'utf8')
  .trim()
  .split(/\r?\n/)
  .map((line) => line.split(','))
const cols: Variable[] = headers.map((name, i) => ({
  name,
  type: Number.isFinite(Number(input[0][i])) ? '等距或等比数据' : '称名或等级数据',
}))
const rows: DataRow[] = input.map((values) =>
  Object.fromEntries(
    values.map((v, i) => [headers[i], cols[i].type === '等距或等比数据' ? Number(v) : v]),
  ),
)
const times = ['前测', '中测', '后测']
const ratings = ['动机1', '动机2', '动机3', '动机4']
const grouped = { page: P.STACK_LINE_PLOT, stackVar: '组别', variables: times } as const
const pair = { xVar: '动机', yVar: '投入' }
const samples: PlotSpec[] = [
  grouped,
  { page: P.BASIC_LINE_PLOT, variables: times, error: 'se' },
  { page: P.BASIC_BAR_PLOT, groupVar: '组别', dataVar: '后测', label: 'both' },
  { page: P.GROUPED_BAR_PLOT, group: '组别', variables: times, label: 'mean', error: 'ci' },
  { page: P.BASIC_BOX_PLOT, variables: times, raw: true },
  {
    page: P.BASIC_SCATTER_PLOT,
    ...pair,
    group: '组别',
    regression: 'linear',
    band: true,
    formula: true,
  },
  { page: P.BASIC_PIE_PLOT, variable: '年级' },
  { page: P.QQ_PLOT, xVar: normalAxis, yVar: '后测' },
  { page: P.PARALLEL_LINE_PLOT, variables: ['组别', ...times] },
  { page: P.PAIRED, variables: times, subject: '编号' },
  { page: P.SCATTER_MATRIX, variables: times },
  { page: P.HISTOGRAM, variable: '动机', density: true, kernel: true },
  { page: P.LIKERT, variables: ratings },
  { page: P.VIOLIN, groupVar: '组别', dataVar: '动机', rain: true },
  { page: P.MATRIX_MAP, xVar: '年级', yVar: '组别', zVar: '投入' },
  { page: P.CORRELATION_MAP, variables: ['动机', '投入', '支持'], correction: 'holm' },
  { page: P.JOHNSON_NEYMAN, ...pair, moderator: '支持', controls: ['前测'] },
  { page: P.FOREST, group: '编号', estimate: '中测', lower: '效能', upper: '投入', reference: 1 },
]
describe('静态绘图', () => {
  it('每个绘图入口都有有效样例', () => {
    expect(samples.map((q) => q.page).toSorted()).toEqual(Object.values(P).toSorted())
    expect(normalizePlotPage({ page: '堆叠折线图', stackVar: '组别' })).toEqual({
      page: P.STACK_LINE_PLOT,
      stackVar: '组别',
    })
    for (const page of ['三维柱状图', '三维散点图'])
      expect(() => normalizePlotPage({ page })).toThrow('分组热图')
  })
  it.each(samples)('$page · 原生路径和文本使用有限坐标，表格和摘要随图提供', (spec) => {
    const subset = spec.page === P.FOREST ? rows.slice(0, 6) : rows
    expect(plotSchema.safeParse(spec).success).toBe(true)
    const figure = drawPlot(spec, subset, cols)
    expect(figure.description).not.toBe('')
    expect(figure.table.length).toBeGreaterThan(1)
    expect(figure.marks.length).toBeGreaterThan(4)
    expect(figure.width).toBe(900)
    expect(figure.height).toBeGreaterThan(100)
    expect(JSON.stringify(figure.marks)).not.toMatch(/NaN|Infinity|undefined|<script/)
    for (const mark of figure.marks) {
      if (mark.kind !== 'text') continue
      expect(mark.x).toBeGreaterThanOrEqual(0)
      expect(mark.x).toBeLessThanOrEqual(figure.width)
      expect(mark.y).toBeGreaterThan(0)
      expect(mark.y).toBeLessThan(figure.height)
    }
  })
  it('对照评审样图的六个均值、置信区间和有效人数', () => {
    const figure = drawPlot(grouped, rows, cols)
    expect(figure.table.slice(1)).toEqual([
      ['前测', '对照组', '120', '65.62', '64.16 – 67.09'],
      ['中测', '对照组', '120', '65.78', '64.24 – 67.33'],
      ['后测', '对照组', '120', '65.29', '63.81 – 66.77'],
      ['前测', '训练组', '120', '65.00', '63.53 – 66.47'],
      ['中测', '训练组', '120', '67.97', '66.37 – 69.56'],
      ['后测', '训练组', '120', '69.91', '68.29 – 71.53'],
    ])
    expect(figure.description).toContain('95%')
    expect(figure.marks.some((m) => m.kind === 'path' && m.dash === '12 7')).toBe(true)
  })
  it('相关热图复用完整记录与多重比较校正', () => {
    const spec = {
      page: P.CORRELATION_MAP,
      variables: ['动机', '投入', '支持'],
      correction: 'holm',
    } as const
    for (const method of ['pearson', 'spearman'] as const) {
      const figure = drawPlot(
        { ...spec, method, variables: [...spec.variables] },
        [...rows, { 动机: 1, 投入: 0 }],
        cols,
      )
      expect(figure.description).toContain('240')
      expect(figure.description).toContain('Holm')
      if (method === 'pearson') expect(figure.table[1][2]).toBe('0.481')
    }
  })
  it('缺失时点样本量和配对选择一致，重复编号不能连线', () => {
    const data = [
      { 编号: 1, 前测: 8, 后测: 18, 组别: '甲' },
      { 编号: 2, 前测: 12, 组别: '甲' },
    ]
    const spec = { ...grouped, variables: ['前测', '后测'] }
    expect(drawPlot(spec, data, cols).table[1]).toContain('10.00')
    expect(drawPlot({ ...spec, complete: true }, data, cols).table[1]).toContain('8.00')
    expect(() =>
      drawPlot(
        { page: P.PAIRED, variables: spec.variables, subject: '编号' },
        [data[0], data[0]],
        cols,
      ),
    ).toThrow('编号重复')
  })
  it('分组排序同步调整自定义标签、个数、均值和区间', () => {
    const data = [
      { 组别: 'A', 前测: 2, 后测: 5 },
      { 组别: 'A', 前测: 4, 后测: 7 },
      { 组别: 'B', 前测: 20, 后测: 30 },
    ]
    const spec: PlotSpec = {
      page: P.GROUPED_BAR_PLOT,
      group: '组别',
      variables: ['前测', '后测'],
      gLabel: ['甲', '乙'],
      iLabel: ['前', '后'],
      error: 'se',
    }
    const released = drawPlot({ ...spec, layout: { order: ['B'] } }, data, cols)
    expect(released.table.slice(1)).toEqual([
      ['乙', '前', '1', '20.00', '—', '—'],
      ['甲', '前', '2', '3.00', '1.41', '2 – 4'],
      ['乙', '后', '1', '30.00', '—', '—'],
      ['甲', '后', '2', '6.00', '1.41', '5 – 7'],
    ])
    expect(drawPlot({ ...spec, layout: { order: ['B'], reverse: true } }, data, cols)).toEqual(
      drawPlot(spec, data, cols),
    )
    expect(
      drawPlot({ ...grouped, layout: { order: ['训练组'], xOrder: ['后测'] } }, rows, cols)
        .table[1],
    ).toEqual(['后测', '训练组', '120', '69.91', '68.29 – 71.53'])
  })
  it('窄栏长轴名保留可读字号，20 列相关图保留所有变量对', () => {
    const yLabel =
      'Students’ ratings of the teacher support they received in a difficult classroom environment'
    const figure = drawPlot({ ...grouped, yLabel, layout: { width: 80 } }, rows, cols)
    const texts = figure.marks.filter((m) => m.kind === 'text')
    expect(Math.min(...texts.map((m) => m.size))).toBeGreaterThan(14)
    expect(texts.map((m) => m.label).join(' ')).toContain('the teacher support')
    const variables = cols
      .filter((c) => c.type === '等距或等比数据' && !/(编号|性别)/.test(c.name))
      .slice(0, 20)
      .map((c) => c.name)
    expect(variables).toHaveLength(20)
    const corr = drawPlot({ page: P.CORRELATION_MAP, variables, layout: { width: 80 } }, rows, cols)
    expect(corr.table).toHaveLength(191)
    expect(corr.height).toBeLessThanOrEqual(corr.width * 4)
  })
  it('轴限制不能排除柱状图零基线或有效区间', () => {
    expect(() => scale(3, 6, { zero: true, min: 2 })).toThrow('基线')
    expect(() => scale(3, 6, { max: 4 })).toThrow()
    expect(scale(2, 2).ratio(2)).toBeGreaterThan(0)
  })
  it('重复绘制确定性一致，原始规格不会被逆序修改', () => {
    const spec: PlotSpec = {
      page: P.BASIC_BAR_PLOT,
      variables: [...times],
      layout: { reverse: true, width: 85 },
    }
    expect(drawPlot(spec, rows, cols)).toEqual(drawPlot(spec, rows, cols))
    expect(spec.variables).toEqual(times)
    const box: PlotSpec = { page: P.BASIC_BOX_PLOT, variables: times, raw: true }
    expect(drawPlot(box, rows, cols)).toEqual(drawPlot(box, rows, cols))
  })
  it('密集散点合并路径，报告中保留原始轨迹', () => {
    const large = Array.from({ length: 25_000 }, (_, i) => rows[i % rows.length])
    const fig = drawPlot({ page: P.BASIC_SCATTER_PLOT, ...pair }, large, cols)
    expect(fig.table[1][1]).toBe('25000')
    expect(fig.marks.length).toBeLessThan(100)
    expect(fig.description).toContain('重叠点合并')
    expect(JSON.stringify(fig.marks).length).toBeLessThan(30_000)
    const chart = reportFigure({
      title: 'ROC',
      x: 'x',
      y: 'y',
      series: [
        {
          name: 'ROC',
          data: [
            [0, 0],
            [0, 1],
            [1, 1],
          ],
        },
      ],
    })
    expect(chart.table.slice(1)).toEqual([
      ['ROC', '0', '0'],
      ['ROC', '0', '1'],
      ['ROC', '1', '1'],
    ])
  })
})

describe('绘图统计量', () => {
  it('单人不产生误差棒，SD、SE 和均值 95% CI 分别计算', () => {
    expect(meanError(1, undefined, 'ci')).toBeUndefined()
    expect(meanError(4, 6, 2)).toBe(12)
    expect(() => meanError(2.4, 4, 'se')).toThrow()
    expect(() => meanError(4, -1, 'se')).toThrow()
    expect(() => meanError(4, 1, -1)).toThrow()
    expect(meanError(4, 6, 'se')).toBe(3)
    expect(meanError(4, 6, 'ci')).toBeCloseTo(9.547338916, 6)
    expect(boxSummary([1, 1, 1, 1, 1, 20]).outliers).toEqual([20])
  })
  it('等宽分箱包含末端边界，密度面积为 1', () => {
    const bins = histogram([0, 1, 2, 3, 4], { bins: 2 })
    expect(bins.map((b) => b.count)).toEqual([2, 3])
    expect(bins.reduce((s, b) => s + (b.upper - b.lower) * b.density, 0)).toBeCloseTo(1)
    expect(histogram([3, 3, 3])[0].count).toBe(3)
    expect(histogram([0, 0.1, 0.2, 0.3, 0.4], { width: 0.1 }).map((b) => b.count)).toEqual([
      1, 1, 1, 2,
    ])
    const outlierCurve = densityCurve([0, 1, 2, 3, 4, 5, 6, 7, 8, 10000])
    expect(Math.max(...outlierCurve.points.map((v) => v[1]))).toBeGreaterThan(0.08)
    expect(() => histogram([0, 1], { width: 0.0001 })).toThrow()
    expect(() => histogram([1, 2], { width: 1, bins: 2 })).toThrow()
    const { points } = densityCurve([1, 2, 3, 4, 5])
    const area = points
      .slice(1)
      .reduce((s, [x, y], i) => s + ((x - points[i][0]) * (y + points[i][1])) / 2, 0)
    expect(area).toBeCloseTo(1, 2)
    expect(() => densityCurve([1, 1])).toThrow()
  })
  it('李克特中点平分，偶数等级在等级之间分开', () => {
    const odd = likertSummary([1, 2, 2, 3], 1, 3)
    expect(odd[1]).toMatchObject({ from: -0.25, to: 0.25, count: 2 })
    expect(likertSummary([0, 0, 1], 0, 2)[0].to).toBe(0)
    expect(() => likertSummary([1, 2, 2.1])).toThrow()
  })
  it('标准正态分位数与线性均值响应区间', () => {
    const qq = quantilePairs(null, [1, 2, 3, 4, 5], 5, false)
    expect(qq.reference[0][0]).toBeCloseTo(-0.67448975, 6)
    expect(qq.points[2][1]).toBe(3)
    const regression = new LinearRegressionOne([1, 2, 3, 4], [2, 3, 5, 8])
    expect(regression.slopeInterval()?.[1]).toBeCloseTo(2 + 4.30265273 * Math.sqrt(0.1), 6)
    expect(regression.slopeInterval(0.01)?.[0]).toBeLessThan(regression.slopeInterval()?.[0] ?? 0)
    expect(() => regression.slopeInterval(1)).toThrow()
    expect(new LinearRegressionOne([1, 2, 3], [2, 4, 6]).slopeInterval()).toBeUndefined()
    const fit = fitTrend([1, 2, 3, 4], [2, 3, 5, 8])
    expect(fit.predict(2.5)).toBeCloseTo(4.5)
    const band = fit.interval(2.5)
    expect(band?.[1]).toBeCloseTo(4.5 + 4.30265273 / Math.sqrt(8), 6)
    expect(fitTrend([1, 2], [1, 3]).interval(1)).toBeUndefined()
  })
})
