import { afterEach, describe, expect, it } from 'vite-plus/test'

import { useData } from '../src/hooks/useData'
import { PLOTS_SUB_PAGES_LABELS as P, useNav } from '../src/hooks/useNav'
import { requestPlot, usePlotRequest } from '../src/hooks/usePlotRequest'
import { splitGroups } from '../src/lib/calculates/groups'
import { plotFields } from '../src/lib/plots/fields'
import { numberLabel } from '../src/lib/plots/paper'
import { plotSchemas } from '../src/lib/plots/schema'
import {
  barData,
  matrixData,
  lineData,
  summarize,
  type LineOptions,
} from '../src/lib/plots/seriesData'
import { prepareAction } from '../src/tools/dataActions'
import { Funcs } from '../src/tools/enum'
import { plotTool } from '../src/tools/plots'
import { currentPlot, preparePlot } from '../src/tools/plots/current'
import { executePlot } from '../src/tools/plots/execute'
import type { DataRow, Variable } from '../src/types'

const cols: Variable[] = [
  { name: '组', type: '称名或等级数据' },
  ...['轮', '前', '后'].map((name) => ({ name, type: '等距或等比数据' as const })),
]
const rows: DataRow[] = [
  { 组: '乙', 轮: 2, 前: 10, 后: 16 },
  { 组: '甲', 轮: 1, 前: 8, 后: 18 },
  { 组: '乙', 轮: 2, 前: 14, 后: 22 },
  { 组: '甲', 轮: 2, 前: 12 },
  { 轮: 1, 前: 20, 后: 24 },
]
const byGroup = { groupVar: '组', dataVar: '前' }
const paired = { variables: ['前', '后'] }

function fields(input: unknown) {
  const { plot } = plotTool.schema.parse({ plot: input })
  return plotFields(plot, cols, rows)
}

describe('绘图工具参数', () => {
  it('每个绘图页面都有且只有一个接入工具的参数定义', () => {
    expect(plotSchemas.map((schema) => schema.shape.page.value).toSorted()).toEqual(
      Object.values(P).toSorted(),
    )
    const advertised = JSON.stringify(plotTool.tool)
    for (const page of Object.values(P)) expect(advertised).toContain(page)
  })
  it.each([P.BASIC_BAR_PLOT, P.BASIC_BOX_PLOT, P.BASIC_LINE_PLOT, P.STACK_LINE_PLOT])(
    '%s 可切换按列或按组，表单保留自定义轴名',
    (page) => {
      const options = {
        page,
        xLabel: '横轴',
        ...(page === P.STACK_LINE_PLOT ? { stackVar: '轮' } : {}),
      }
      expect(fields({ ...options, ...paired })).toMatchObject({
        type: 'peer',
        xLabel: '横轴',
        ...paired,
      })
      expect(fields({ ...options, ...byGroup })).toMatchObject({
        type: 'independent',
        xLabel: '横轴',
        ...byGroup,
      })
      expect(() => fields({ ...options, ...paired, ...byGroup })).toThrow('只传')
      expect(() => fields({ ...options })).toThrow('variables')
    },
  )
  it('分组柱状与分组热传递全部可选参数', () => {
    const grouped = {
      group: '组',
      ...paired,
      gLabel: ['B', 'A'],
      iLabel: ['第一次', '第二次'],
      error: 1.96,
      label: 'both',
      minY: -2,
      maxY: 24,
    }
    const heatmap = { xVar: '轮', yVar: '组', zVar: '前', statistic: 'median' }
    expect(fields({ page: P.GROUPED_BAR_PLOT, ...grouped })).toEqual(grouped)
    expect(fields({ page: P.MATRIX_MAP, ...heatmap })).toEqual(heatmap)
  })
  it.each([
    { page: P.MATRIX_MAP, xVar: '组', yVar: '轮', zVar: '组' },
    { page: P.BASIC_BAR_PLOT, variables: ['组'] },
    { page: P.GROUPED_BAR_PLOT, group: '不存在', ...paired },
    { page: P.GROUPED_BAR_PLOT, group: '组', ...paired, gLabel: ['一组'] },
    { page: P.GROUPED_BAR_PLOT, group: '组', ...paired, iLabel: ['同一', '同一'] },
    { page: P.BASIC_BAR_PLOT, ...paired, error: 4 },
    { page: P.STACK_LINE_PLOT, ...byGroup, stackVar: '组' },
    { page: P.BASIC_LINE_PLOT, ...paired, minY: 2, maxY: 2 },
    { page: P.BASIC_BOX_PLOT, variables: [] },
    { page: P.BASIC_BOX_PLOT, variables: ['前', '前'] },
    { page: P.BASIC_BOX_PLOT, ...paired, script: 'abc' },
  ])('拒绝无效参数 %j', (values) => {
    expect(() => fields(values)).toThrow()
  })
  it('校验使用当前筛选后的记录，并区分整行有效和按列有效', () => {
    const incomplete = [{ 前: 2 }, { 后: 4 }]
    expect(() => plotFields({ page: P.BASIC_BAR_PLOT, ...paired }, cols, incomplete)).toThrow(
      '完整',
    )
    expect(plotFields({ page: P.BASIC_BOX_PLOT, ...paired }, cols, incomplete)).toEqual({
      type: 'peer',
      ...paired,
    })
    expect(() => plotFields({ page: P.BASIC_LINE_PLOT, ...paired }, cols, [])).toThrow('筛选后')
  })
})

describe('绘图请求的回执', () => {
  afterEach(() => {
    useNav.setState(useNav.getInitialState())
    useData.setState(useData.getInitialState())
    expect(usePlotRequest.getState().pending).toBeUndefined()
  })
  it('渲染完成才回传成功，同一页面第二次请求生成独立的表单与图片', async () => {
    const signal = new AbortController().signal
    const first = executePlot({ plot: { page: P.BASIC_BOX_PLOT, ...paired } }, cols, rows, signal)
    const { sequence, pending } = usePlotRequest.getState()
    expect(useNav.getState().activeMainPage).toBe('绘图')
    expect(useNav.getState().activePlotsViewSubPage).toBe(P.BASIC_BOX_PLOT)
    expect(pending?.values).toEqual({ type: 'peer', ...paired })
    pending?.complete()
    await expect(first).resolves.toEqual({
      page: P.BASIC_BOX_PLOT,
      values: { type: 'peer', ...paired },
    })
    const second = executePlot({ plot: { page: P.BASIC_BOX_PLOT, ...byGroup } }, cols, rows, signal)
    expect(usePlotRequest.getState().sequence).toBe(sequence + 1)
    expect(usePlotRequest.getState().pending?.values).toEqual({ type: 'independent', ...byGroup })
    usePlotRequest.getState().pending?.fail(new Error('箱线图生成失败'))
    await expect(second).rejects.toThrow('箱线图生成失败')
  })
  it('中止、离开页面和数据变化均使待处理请求失效', async () => {
    const controller = new AbortController()
    const create = () => requestPlot(P.BASIC_BAR_PLOT, paired, controller.signal)
    const first = create()
    const stale = usePlotRequest.getState().pending
    const second = create()
    await expect(first).rejects.toThrow('新的绘图请求')
    stale?.complete()
    expect(usePlotRequest.getState().pending).toBeDefined()
    useNav.getState().setMainPage('变量')
    await expect(second).rejects.toThrow('离开')
    const third = create()
    useNav.getState().setPlotsViewSubPage(P.BASIC_LINE_PLOT)
    await expect(third).rejects.toThrow('离开')
    const fourth = create()
    useData.setState((state) => ({ revision: state.revision + 1 }))
    await expect(fourth).rejects.toThrow('数据已更改')
    const fifth = create()
    controller.abort()
    await expect(fifth).rejects.toMatchObject({ name: 'AbortError' })
    await expect(create()).rejects.toMatchObject({ name: 'AbortError' })
  })
  it('助手仅复用同一图的允许字段，切换分箱方式后不会保留冲突选项', async () => {
    const page = P.HISTOGRAM
    useNav.setState({ activeMainPage: '绘图', activePlotsViewSubPage: page })
    const values = {
      variable: '前',
      bins: 6,
      layout: { note: '本机图注', order: ['A'] },
      xLabel: '自定义标签',
    }
    usePlotRequest.setState({ current: { page, plotId: 'nonexistent', values } })
    expect(currentPlot().settings).toEqual({ page, variable: '前', bins: 6 })
    const next = preparePlot({ plot: { page, variable: '前', binWidth: 2 }, reuse_current: true })
    expect(next.plot).not.toHaveProperty('bins')
    expect(next.previous).not.toHaveProperty('bins')
    expect(next.previous?.layout).toEqual(values.layout)
    const signal = new AbortController().signal
    const save = prepareAction(Funcs.EXPORT_RESULT, { target: 'plot', format: 'svg' }, signal)
    expect(save.summary).toContain('psychpen.svg')
    expect(
      prepareAction(Funcs.EXPORT_RESULT, { target: 'plot', format: 'png600' }, signal).summary,
    ).toContain('600 dpi')
    usePlotRequest.setState({ current: undefined })
    await expect(save.run()).rejects.toThrow('图表已变更')
    expect(() => prepareAction(Funcs.EXPORT_RESULT, { target: 'plot' }, signal)).toThrow('生成图表')
  })
  it('修改图表不会把旧标签套用到不同的变量或图表类型上', async () => {
    const page = P.BASIC_LINE_PLOT
    useNav.setState({ activeMainPage: '绘图', activePlotsViewSubPage: page })
    usePlotRequest.setState({
      current: { page, plotId: 'mock', values: { ...paired, xLabel: '旧标签' } },
    })
    for (const plot of [
      { page, variables: ['后', '前'] },
      { page: P.BASIC_BOX_PLOT, ...paired },
    ]) {
      await expect(
        executePlot({ plot, reuse_current: true }, cols, rows, new AbortController().signal),
      ).rejects.toThrow('保留图表类型和变量')
    }
    expect(usePlotRequest.getState().current?.plotId).toBe('mock')
  })
})

describe('绘图数据', () => {
  const line: LineOptions = {
    type: 'independent',
    groupVar: '轮',
    dataVar: '前',
    stackVar: '组',
    statistic: 'mean',
    label: true,
    smooth: false,
  }
  it('按组别和横轴汇总，缺少交叉单元格时不伪造数值', () => {
    expect(lineData(rows, line)).toMatchObject({
      x: ['1', '2'],
      series: [
        { name: '甲', data: [8, 12] },
        { name: '乙', data: [null, 12] },
      ],
    })
    expect(lineData(rows, { ...line, statistic: 'count' }).series[1].data).toEqual([0, 2])
    expect(lineData(rows, { ...line, statistic: 'min' }).series[1].data).toEqual([null, 10])
    expect(lineData(rows, { ...line, type: 'peer', ...paired }).series).toEqual([
      { name: '甲', data: [10, 18] },
      { name: '乙', data: [12, 19] },
    ])
    expect(summarize([3, 2, 1, 8], 'median')).toBe(2.5)
    expect(summarize([3, 2, 1, 8], 'max')).toBe(8)
    expect(summarize([3, 2, 1, 8], 'sum')).toBe(14)
  })
  it('分组柱状图只使用完整记录，单观测不画不存在的标准差', () => {
    const grouped = barData(rows, {
      group: '组',
      ...paired,
      label: 'both',
      error: 1,
      gLabel: ['B', 'A'],
    })
    expect(grouped.x).toEqual(['B', 'A'])
    expect(grouped.series[0]).toEqual({
      name: '前',
      bars: [
        { mean: 8, sd: undefined },
        { mean: 12, sd: Math.sqrt(8) },
      ],
    })
    expect(grouped.series[1].bars.map((bar) => bar.mean)).toEqual([18, 19])
    expect(
      barData(rows, { type: 'peer', ...paired, label: 'mean', error: 0 }).series[0].bars.map(
        (bar) => bar.mean,
      ),
    ).toEqual([13, 20])
    expect(
      barData(rows, {
        type: 'independent',
        ...byGroup,
        label: 'mean',
        error: 1,
      }).series[0].bars.map((bar) => bar.mean),
    ).toEqual([10, 12])
  })
  it.each([
    ['B', 'A'],
    ['甲10', '甲2'],
    [10, 2],
  ])('组别 %s、%s 的柱状、折线和统计结果排序一致', (b, a) => {
    const sample = [
      { g: b, v: 10 },
      { g: a, v: 80 },
      { g: b, v: 12 },
    ]
    const { groups } = splitGroups(sample, 'v', 'g')
    const options = { type: 'independent' as const, groupVar: 'g', dataVar: 'v' }
    const basic = barData(sample, { ...options, error: 0, label: 'mean' })
    const custom = barData(sample, {
      group: 'g',
      variables: ['v'],
      error: 0,
      label: 'mean',
      gLabel: ['首组', '次组'],
    })
    const points = lineData(sample, { ...options, statistic: 'mean', label: true, smooth: false })
    expect(groups).toEqual([String(a), String(b)])
    expect(basic.x).toEqual(groups)
    expect(custom.x).toEqual(['首组', '次组'])
    expect(points.x).toEqual(groups)
    expect(basic.series[0].bars.map((bar) => bar.mean)).toEqual([80, 11])
    expect(custom.series[0].bars.map((bar) => bar.mean)).toEqual([80, 11])
    expect(points.series[0].data).toEqual([80, 11])
  })
  it('分组热图按有效类别组合统计，保留类别与数值的对应关系', () => {
    expect(matrixData(rows, '组', '轮', '前', 'mean')).toEqual({
      x: ['甲', '乙'],
      y: ['1', '2'],
      z: [
        [0, 0, 8],
        [0, 1, 12],
        [1, 1, 12],
      ],
    })
    expect(matrixData(rows, '组', '轮', '前', 'count').z).toEqual([
      [0, 0, 1],
      [0, 1, 1],
      [1, 1, 2],
    ])
  })
  it('小数值在绘图和计算误差棒时不会被提前舍入为 0', () => {
    const sample = [{ v: 1e-8 }, { v: 3e-8 }]
    const { series } = barData(sample, { type: 'peer', variables: ['v'], error: 1, label: 'both' })
    expect(series[0].bars[0].mean).toBe(2e-8)
    expect(series[0].bars[0].sd).toBeGreaterThan(0)
    expect(summarize([1e-8, 3e-8], 'mean')).toBe(2e-8)
    expect(numberLabel(2e-8, 3)).toBe('2.000e-8')
    expect(numberLabel(Math.sqrt(8), 4)).toBe('2.8284')
    expect(numberLabel(NaN)).toBe('—')
  })
  it('空样本、重复变量、异常标签和错误的坐标轴范围明确报错', () => {
    expect(() => barData([], { type: 'peer', ...paired, label: 'both', error: 1 })).toThrow('完整')
    expect(() => lineData(rows, { ...line, minY: 5, maxY: 1 })).toThrow('最大值')
    expect(() =>
      barData(rows, { group: '组', ...paired, label: 'both', error: 1, gLabel: ['a'] }),
    ).toThrow('标签')
    expect(() => lineData(rows, { ...line, dataVar: '轮' })).toThrow('不同')
  })
})
