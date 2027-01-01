import { describe, expect, it } from 'vite-plus/test'

import { PLOTS_SUB_PAGES_LABELS as P } from '../src/hooks/useNav'
import { calculate, prepareRows } from '../src/lib/calculates/pipeline'
import { drawPlot } from '../src/lib/plots/draw'
import { normalAxis, normalizePlotPage } from '../src/lib/plots/options'
import { scale } from '../src/lib/plots/paper'
import { plotSchema, type PlotSpec } from '../src/lib/plots/schema'
import { reportFigure } from '../src/lib/publication/chart'
import { dataset } from './fixtures/datasets'

const bfi = await dataset('bfi')
const rows = bfi.data
  .filter((r) => bfi.cols.every(({ name }) => r[name] !== undefined))
  .slice(0, 300)
  .map((row) => ({ ...row, gender: String(row.gender) }))
const { dataCols: cols } = calculate(bfi.cols, rows)
const items = ['N1', 'N2', 'N3']
const grouped = { page: P.STACK_LINE_PLOT, stackVar: 'gender', variables: items } as const
const pair = { xVar: 'N1', yVar: 'N2' }
const estimates = prepareRows([
  { item: 'N1', mean: 3.03, low: 2.74, high: 3.32 },
  { item: 'N2', mean: 3.38, low: 3.14, high: 3.63 },
  { item: 'N3', mean: 3.1, low: 2.83, high: 3.36 },
])
const samples: PlotSpec[] = [
  grouped,
  { page: P.BASIC_LINE_PLOT, variables: items, error: 'se' },
  { page: P.BASIC_BAR_PLOT, groupVar: 'gender', dataVar: 'N3', label: 'both' },
  { page: P.GROUPED_BAR_PLOT, group: 'gender', variables: items, label: 'mean', error: 'ci' },
  { page: P.BASIC_BOX_PLOT, variables: items, raw: true },
  {
    page: P.BASIC_SCATTER_PLOT,
    ...pair,
    group: 'gender',
    regression: 'linear',
    band: true,
    formula: true,
  },
  { page: P.BASIC_PIE_PLOT, variable: 'education' },
  { page: P.QQ_PLOT, xVar: normalAxis, yVar: 'N3' },
  { page: P.PARALLEL_LINE_PLOT, variables: ['gender', ...items] },
  { page: P.PAIRED, variables: items, subject: 'rownames' },
  { page: P.SCATTER_MATRIX, variables: items },
  { page: P.HISTOGRAM, variable: 'N1', density: true, kernel: true },
  { page: P.LIKERT, variables: [...items, 'N4'], levels: 6 },
  { page: P.VIOLIN, groupVar: 'gender', dataVar: 'N1', rain: true },
  { page: P.MATRIX_MAP, xVar: 'education', yVar: 'gender', zVar: 'N2' },
  { page: P.CORRELATION_MAP, variables: ['N1', 'N2', 'age'], correction: 'holm' },
  { page: P.JOHNSON_NEYMAN, ...pair, moderator: 'age', controls: ['C1'] },
  { page: P.FOREST, group: 'item', estimate: 'mean', lower: 'low', upper: 'high', reference: 3 },
]
describe('静态绘图', () => {
  it('每个绘图入口都有有效样例', () => {
    expect(samples.map((q) => q.page).toSorted()).toEqual(Object.values(P).toSorted())
    expect(normalizePlotPage({ page: '堆叠折线图', stackVar: 'gender' })).toEqual({
      page: P.STACK_LINE_PLOT,
      stackVar: 'gender',
    })
    for (const page of ['三维柱状图', '三维散点图'])
      expect(() => normalizePlotPage({ page })).toThrow('分组热图')
  })
  it.each(samples)('$page · 原生路径和文本使用有限坐标，表格和摘要随图提供', (spec) => {
    expect(plotSchema.safeParse(spec).success).toBe(true)
    const figure =
      spec.page === P.FOREST
        ? drawPlot(spec, estimates.rows, calculate(estimates.cols, estimates.rows).dataCols)
        : drawPlot(spec, rows, cols)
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
  it('bfi 的分组均值、置信区间和有效人数与 R 一致', () => {
    const figure = drawPlot(grouped, rows, cols)
    expect(figure.table.slice(1)).toEqual([
      ['N1', '1', '115', '3.03', '2.74 – 3.32'],
      ['N2', '1', '115', '3.38', '3.14 – 3.63'],
      ['N3', '1', '115', '3.10', '2.83 – 3.36'],
      ['N1', '2', '185', '2.94', '2.72 – 3.16'],
      ['N2', '2', '185', '3.67', '3.45 – 3.89'],
      ['N3', '2', '185', '3.23', '3 – 3.46'],
    ])
    expect(figure.description).toContain('95%')
    expect(figure.marks.some((m) => m.kind === 'path' && m.dash === '12 7')).toBe(true)
  })
  it('相关热图复用完整记录与多重比较校正', () => {
    const spec = {
      page: P.CORRELATION_MAP,
      variables: ['N1', 'N2', 'age'],
      correction: 'holm',
    } as const
    for (const method of ['pearson', 'spearman'] as const) {
      const figure = drawPlot(
        { ...spec, method, variables: [...spec.variables] },
        [...rows, { N1: 1, N2: 0 }],
        cols,
      )
      expect(figure.description).toContain('300')
      expect(figure.description).toContain('Holm')
      if (method === 'pearson') expect(figure.table[1][2]).toBe('0.709')
    }
  })
  it('缺失时点样本量和配对选择一致，重复编号不能连线', () => {
    const data = [
      { rownames: 1, N1: 8, N3: 18, gender: '甲' },
      { rownames: 2, N1: 12, gender: '甲' },
    ]
    const spec = { ...grouped, variables: ['N1', 'N3'] }
    expect(drawPlot(spec, data, cols).table[1]).toContain('10.00')
    expect(drawPlot({ ...spec, complete: true }, data, cols).table[1]).toContain('8.00')
    expect(() =>
      drawPlot(
        { page: P.PAIRED, variables: spec.variables, subject: 'rownames' },
        [data[0], data[0]],
        cols,
      ),
    ).toThrow('编号重复')
  })
  it('分组排序同步调整自定义标签、个数、均值和区间', () => {
    const data = [
      { gender: 'A', N1: 2, N3: 5 },
      { gender: 'A', N1: 4, N3: 7 },
      { gender: 'B', N1: 20, N3: 30 },
    ]
    const spec: PlotSpec = {
      page: P.GROUPED_BAR_PLOT,
      group: 'gender',
      variables: ['N1', 'N3'],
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
      drawPlot({ ...grouped, layout: { order: ['2'], xOrder: ['N3'] } }, rows, cols).table[1],
    ).toEqual(['N3', '2', '185', '3.23', '3 – 3.46'])
  })
  it('窄栏长轴名保留可读字号，20 列相关图保留所有变量对', () => {
    const yLabel =
      'Students’ ratings of the teacher support they received in a difficult classroom environment'
    const figure = drawPlot({ ...grouped, yLabel, layout: { width: 80 } }, rows, cols)
    const texts = figure.marks.filter((m) => m.kind === 'text')
    expect(Math.min(...texts.map((m) => m.size))).toBeGreaterThan(14)
    expect(texts.map((m) => m.label).join(' ')).toContain('the teacher support')
    const variables = cols
      .filter((c) => c.type === '等距或等比数据' && c.name !== 'rownames')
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
      variables: [...items],
      layout: { reverse: true, width: 85 },
    }
    expect(drawPlot(spec, rows, cols)).toEqual(drawPlot(spec, rows, cols))
    expect(spec.variables).toEqual(items)
    const box: PlotSpec = { page: P.BASIC_BOX_PLOT, variables: items, raw: true }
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
