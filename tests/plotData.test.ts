import { describe, expect, it } from 'vite-plus/test'

import { PLOTS_SUB_PAGES_LABELS as P } from '../src/hooks/useNav'
import { pieSlices, qqDotCount } from '../src/lib/plots/columns'
import { normalAxis, wordSizes } from '../src/lib/plots/options'
import { fitScatter, scatterPoints } from '../src/lib/plots/scatterFit'
import { wordCloudList } from '../src/lib/plots/wordCloud'
import { plotTool } from '../src/tools/plots'
import { plotFields } from '../src/tools/plots/execute'
import type { DataRow, Variable } from '../src/types'

const cols: Variable[] = [
  { name: 'X', type: '等距或等比数据' },
  { name: 'Y', type: '等距或等比数据' },
  { name: 'Z', type: '等距或等比数据' },
  { name: '组别', type: '称名或等级数据' },
]
const rows: DataRow[] = [
  { X: 1, Y: 3, Z: 5, 组别: '甲' },
  { X: 2, Y: 2, 组别: '甲' },
  { X: 3, Y: 6, Z: 1, 组别: '乙' },
  { X: 4, Y: 8, Z: 7 },
  { X: 5, Y: 4, Z: 2 },
  { X: 6, Z: 1 },
  { Y: 9, Z: 2 },
]

function fields(input: unknown, data = rows) {
  return plotFields(plotTool.schema.parse({ plot: input }).plot, cols, data)
}

const scatter = { page: P.BASIC_SCATTER_PLOT, xVar: 'X', yVar: 'Y' }
const spatial = { ...scatter, page: P.THREE_D_SCATTER_PLOT, zVar: 'Z' }
const qq = { ...scatter, page: P.QQ_PLOT }
const pie = { page: P.BASIC_PIE_PLOT, variable: '组别' }
const parallel = { page: P.PARALLEL_LINE_PLOT, variables: ['组别', 'X', 'Z'] }
const cloud = { page: P.WORD_CLOUD_PLOT, variable: '组别' }

describe('助手绘图的变量、选项与有效样本', () => {
  it.each([
    { ...scatter, xLabel: '横轴', regression: 'polynomial', formula: true },
    { ...spatial, dotSize: 8, zLabel: '高度' },
    { ...qq, xVar: normalAxis, dotCount: 60, standardize: true },
    { ...pie, label: 'both', labels: ['A', 'B'] },
    { ...parallel, lineColor: '#AABBCC', labels: ['组', '甲', '乙'] },
    { ...cloud, filter: ['__single', '__number'], split: false, color: '#123456' },
  ])('$page 将参数原样交给手动表单', ({ page, ...options }) => {
    expect(fields({ page, ...options })).toEqual(options)
  })

  it('Q-Q 图默认取点数随筛选后共同有效样本变化，标准正态轴无需数据列', () => {
    expect(fields(qq)).toMatchObject({ dotCount: 5 })
    expect(fields({ ...qq, xVar: normalAxis })).toMatchObject({ dotCount: 6 })
    expect(fields({ ...qq, yVar: normalAxis })).toMatchObject({ dotCount: 6 })
    expect(fields(qq, rows.slice(0, 3))).toMatchObject({ dotCount: 4 })
    expect(
      qqDotCount(
        Array.from({ length: 1100 }, () => ({ X: 1 })),
        'X',
        normalAxis,
      ),
    ).toBe(1000)
  })

  it('禁止把未配对的行拼成一组散点', () => {
    expect(() => fields(spatial, rows.slice(-2))).toThrow('完整记录')
    expect(scatterPoints(rows, 'X', 'Y', 'none')).toEqual([
      [1, 3],
      [2, 2],
      [3, 6],
      [4, 8],
      [5, 4],
    ])
  })

  it('不可拟合的回归线返回具体错误；不需要回归线时仍可绘制', () => {
    expect(() => scatterPoints([{ X: 0, Y: 1 }], 'X', 'Y', 'logarithmic')).toThrow('正数')
    expect(() => scatterPoints([{ X: 1, Y: -1 }], 'X', 'Y', 'exponential')).toThrow('正数')
    expect(() => scatterPoints(rows.slice(0, 2), 'X', 'Y', 'polynomial')).toThrow('3 个不同')
    const constant = [
      { X: 1, Y: 1 },
      { X: 1, Y: 2 },
    ]
    expect(() => scatterPoints(constant, 'X', 'Y', 'linear')).toThrow('2 个不同')
    expect(scatterPoints(constant, 'X', 'Y', 'none')).toHaveLength(2)
  })

  it.each(['linear', 'logarithmic', 'exponential', 'polynomial'] as const)(
    '%s 的显示公式能还原每个绘制点，保留小系数、负号和科学计数法',
    (method) => {
      const observed = [1, 3, 2, 4, 7, 5, 8, 8]
      const points = [1, 2, 4, 5, 6, 8, 9, 10].map((x, i) => [x * 10000, observed[i]])
      const fit = fitScatter(points, method)
      if (method === 'linear') expect(fit.points.at(-1)?.[1]).toBeCloseTo(8.021996615905245, 12)
      const pattern = {
        linear: /^y = (.+)x \+ (.+)$/,
        logarithmic: /^y = (.+)ln\(x\) − (.+)$/,
        exponential: /^y = (.+) × e\^\((.+)x\)$/,
        polynomial: /^y = (.+)x² \+ (.+)x \+ (.+)$/,
      }[method]
      expect(fit.expression).toMatch(pattern)
      const [a, b, c] = pattern.exec(fit.expression)?.slice(1).map(Number) ?? []
      for (const [x, y] of fit.points) {
        const predicted = {
          linear: a * x + b,
          logarithmic: a * Math.log(x) - b,
          exponential: a * Math.exp(b * x),
          polynomial: a * x * x + b * x + c,
        }[method]
        expect(predicted).toBeCloseTo(y, 12)
      }
    },
  )

  it.each(['linear', 'logarithmic', 'exponential', 'polynomial'] as const)(
    '大基数横轴的 %s 回归保留趋势、单位和原始刻度',
    (method) => {
      const time = 1_700_000_000
      const points = Array.from({ length: 8 }, (_, i) => [
        time + i,
        {
          linear: 1 + 3 * i,
          exponential: 2 * Math.exp(0.1 * i),
          polynomial: 1 + 2 * i + i * i,
          logarithmic: 1 + 3 * time * Math.log1p(i / time),
        }[method],
      ])
      const fit = fitScatter(points.toReversed(), method)
      expect(fit.expression).toContain(
        method === 'logarithmic' ? `ln(x / ${time})` : `(x − ${time})`,
      )
      expect(fit.expression).not.toMatch(/NaN|Infinity/)
      for (const [index, [x, y]] of fit.points.entries()) {
        expect(x).toBe(points[index][0])
        expect(y).toBeCloseTo(points[index][1], 8)
      }
    },
  )

  it('平移大基数 Y 时恢复原始刻度，普通数据仍显示原式', () => {
    const time = 1_700_000_000
    const points = [
      [0, time],
      [1, time + 2],
      [2, time + 4],
    ]
    expect(fitScatter(points, 'linear')).toEqual({ points, expression: `(y − ${time}) = 2x + 0` })
    expect(
      fitScatter(
        [
          [1, 3],
          [2, 5],
          [3, 7],
        ],
        'linear',
      ).expression,
    ).toBe('y = 2x + 1')
  })

  it('饼图按有效类别计数，数值类别按数值升序绑定标签', () => {
    expect(pieSlices(rows, '组别')).toEqual([
      { name: '甲', value: 2 },
      { name: '乙', value: 1 },
    ])
    expect(pieSlices([{ x: 12 }, { x: 2 }, { x: 2 }], 'x', ['低', '高'])).toEqual([
      { name: '低', value: 2 },
      { name: '高', value: 1 },
    ])
  })

  it('饼图文本类别和分组统计使用相同的中文自然顺序', () => {
    const data = [{ group: '第10组' }, { group: '第2组' }, { group: '第2组' }, { group: '第1组' }]
    expect(pieSlices(data, 'group')).toEqual([
      { name: '第1组', value: 1 },
      { name: '第2组', value: 2 },
      { name: '第10组', value: 1 },
    ])
    expect(pieSlices(data, 'group', ['一', '二', '十'])).toEqual([
      { name: '一', value: 1 },
      { name: '二', value: 2 },
      { name: '十', value: 1 },
    ])
  })

  it('词云使用有效文本，分词和整项计数都遵守过滤设置', async () => {
    const text = [
      { word: '苹果 香蕉' },
      { word: '苹果 !' },
      { word: '橙子' },
      { word: ' ' },
      { word: undefined },
    ]
    const signal = new AbortController().signal
    const options = { variable: 'word', filter: ['__punctuation'], ...wordSizes }
    expect(await wordCloudList(text, options, signal, (value) => value.split(' '))).toEqual([
      ['苹果', 60],
      ['香蕉', 12],
      ['橙子', 12],
    ])
    expect(await wordCloudList(text, options, signal)).toEqual([
      ['苹果 香蕉', 12],
      ['橙子', 12],
    ])
    await expect(wordCloudList(text, { ...options, filter: ['.*'] }, signal)).rejects.toThrow(
      '没有符合',
    )
  })

  it('停止绘制时不再分词，也不返回半份词表', async () => {
    const controller = new AbortController()
    const options = { variable: '组别', ...wordSizes }
    const signal = controller.signal
    let tokenized = 0
    await expect(
      wordCloudList(rows, options, signal, (text) => {
        tokenized++
        controller.abort()
        return [text]
      }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(tokenized).toBe(1)
    await expect(wordCloudList(rows, options, signal)).rejects.toMatchObject({ name: 'AbortError' })
  })

  it.each([
    { ...scatter, yVar: '组别' },
    { ...scatter, formula: true },
    { ...scatter, regression: 'unknown' },
    { ...spatial, zVar: 'X' },
    { ...spatial, zVar: '不存在' },
    { ...qq, xVar: normalAxis, yVar: normalAxis },
    { ...qq, dotCount: 1001 },
    { ...qq, dotCount: 4.5 },
    { ...pie, labels: ['缺少另一个标签'] },
    { ...pie, labels: ['重复', '重复'] },
    { ...parallel, labels: ['缺少其他标签'] },
    { ...parallel, variables: ['X', 'X'] },
    { ...cloud, min: 70 },
    { ...cloud, max: 12 },
    { ...cloud, filter: ['.*'] },
    { ...cloud, color: 'url(example)' },
    { ...cloud, unrelated: true },
  ])('拒绝不符合原表单、列类型或工具限制的参数 %j', (input) => {
    expect(() => fields(input)).toThrow()
  })
})
