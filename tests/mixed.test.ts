import { afterAll, describe, expect, it, vi } from 'vite-plus/test'

import { multilevelReport, longitudinalReport } from '../src/lib/calculates/mixed'
import { longitudinalDesign, multilevelDesign } from '../src/lib/calculates/mixedDesign'
import { closeIdleR } from '../src/lib/calculates/r/runtime'
vi.mock('webr', async (original) => {
  const w = await original<typeof import('webr')>()
  return {
    ...w,
    WebR: class extends w.WebR {
      constructor(opts: ConstructorParameters<typeof w.WebR>[0]) {
        super({ ...opts, channelType: w.ChannelType.PostMessage })
      }
    },
  }
})
const signal = new AbortController().signal
afterAll(closeIdleR)
const data = Array.from({ length: 180 }, (_, i) => {
  const id = Math.floor(i / 5),
    t = i % 5,
    g = id % 2,
    z = Math.cos(id * 2.18)
  const x = Math.sin(0.71 * i) + 0.45 * z
  const y =
    5 +
    0.55 * x +
    1.2 * g +
    0.32 * t +
    g * 0.43 * t +
    Math.cos(0.23 * id) * 1.4 +
    Math.sin(0.68 * id) * 0.39 * t +
    Math.sin(3.61 * i) * 0.52 +
    Math.cos(2.1 * i) * 0.53
  return { id, t, g, x, y, z }
}).filter((_, i) => i % 17 !== 0)
const hlm = {
  y: 'y',
  cluster: 'id',
  within: ['x'],
  between: ['z'],
  interaction: 'x',
  moderator: 'z',
}
const lmm = { y: 'y', subject: 'id', time: 't', group: 'g', controls: ['x'] }

describe('聚类与长表输入', () => {
  it('组内偏差的和在每组均为零，连续二层预测变量按行加权中心化', () => {
    const { ids, terms } = multilevelDesign(data, hlm)
    for (const group of new Set(ids))
      expect(terms[0].values.reduce((s, x, i) => (ids[i] === group ? s + x : s), 0)).toBeCloseTo(
        0,
        10,
      )
    for (const term of terms.slice(1, 3))
      expect(term.values.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 10)
    expect(multilevelDesign(data, { cluster: 'id', y: 'y' }).terms).toHaveLength(0)
    expect(
      multilevelDesign(data, { ...hlm, group: 'g', moderator: 'g', slope: 'x' }).random?.values,
    ).toEqual(terms[0].values)
  })
  it('拒绝不变的一层预测、错分层和不完整的交互', () => {
    expect(() => multilevelDesign(data, { ...hlm, between: ['t'] })).toThrow('同一 ID')
    expect(() => multilevelDesign(data, { ...hlm, within: ['g'], interaction: 'g' })).toThrow(
      '无组内变异',
    )
    expect(() => multilevelDesign(data, { ...hlm, interaction: undefined })).toThrow('跨层')
    expect(() => multilevelDesign(data, { ...hlm, slope: 't' })).toThrow('随机斜率')
    expect(() => multilevelDesign(data.slice(0, 7), hlm)).toThrow('三个 ID')
    expect(() => multilevelDesign(data, { ...hlm, within: ['z'] })).toThrow('重复')
  })
  it('在分配交互项之前限制设计矩阵，AR(1) 还需限制单个 ID 的相关矩阵', () => {
    const wide = Array.from({ length: 120 }, (_, i) => ({
      id: i % 10,
      g: i % 10,
      t: Math.floor(i / 10),
      y: i,
    }))
    expect(() => longitudinalDesign(wide, { ...lmm, controls: [], timeMode: 'factor' })).toThrow(
      '固定效应参数过多',
    )
    const dense = Array.from({ length: 4500 }, (_, i) => ({ id: i % 3, t: i, y: i % 9 }))
    expect(() =>
      longitudinalDesign(dense, { subject: 'id', time: 't', y: 'y', residual: 'ar1' }),
    ).toThrow('相关矩阵过大')
  })
  it('长表的参照顺序与轨迹矩阵一致，AR(1) 不允许重复或分数时间', () => {
    const ar = { ...lmm, residual: 'ar1' as const }
    const base = longitudinalDesign(data, { ...ar, reference: '1' })
    expect(base.levels).toEqual(['1', '0'])
    expect(base.trajectory.predictions.slice(0, 5)).toEqual([1, 0, 0, 0, 0])
    expect(() => longitudinalDesign([...data, data[0]], ar)).toThrow('AR(1)')
    expect(() =>
      longitudinalDesign(
        data.map((r) => ({ ...r, t: r.t / 2 })),
        ar,
      ),
    ).toThrow('整数')
    expect(() => longitudinalDesign(data, { ...lmm, reference: 'C' })).toThrow('参照组')
    expect(() => longitudinalDesign(data, { ...lmm, group: 'x', controls: [] })).toThrow('同一 ID')
  })
})

describe.runIf(process.env.TEST_WEBR_PACKAGES === '1')('真实 webR · nlme，独立 R 公式基准', () => {
  it('同一样本的零模型、分解与跨层交互', async () => {
    const result = await multilevelReport([...data, { id: 1 }], hlm, signal)
    expect(result).toContain('排除 1 条')
    expect(result).toContain('ICC = <i>.573')
    expect(result).toContain('x（组内） | <i>.645')
    expect(result).toContain('x（组均值） | <i>.079')
    expect(result).toContain('x（组内） × z | <i>-.149')
    expect(result).toContain('622.828')
    const baseline = await multilevelReport(data, { y: 'y', cluster: 'id' }, signal)
    expect(baseline).toContain('629.694')
  }, 120000)
  it('不齐时间的随机斜率与组间轨迹，交换参照组后方向翻转', async () => {
    const opt = { ...lmm, random: 'slope' as const }
    const { report, chart } = await longitudinalReport(data, opt, signal)
    expect(report).toContain('463.399')
    expect(report).toContain('t × g［1］ | <i>.376')
    expect(report).toContain('随机斜率方差 | <i>.035')
    expect(chart.series[0].data[0]).toEqual([0, expect.closeTo(5.12589, 4)])
    const other = await longitudinalReport(data, { ...opt, reference: '1' }, signal)
    expect(other.report).toContain('t × g［0］ | <i>-.376')
    expect(other.chart.series[1].data[0]).toEqual([0, expect.closeTo(5.12589, 4)])
  }, 30000)
  it('分类时间、AR(1) 和 ML，交互检验匹配 anova.lme 的四自由度联合检验', async () => {
    const { report } = await longitudinalReport(
      data,
      { ...lmm, timeMode: 'factor', method: 'ML', residual: 'ar1' },
      signal,
    )
    expect(report).toContain('AR(1) 系数 | <i>-.038')
    expect(report).toContain('t × g | 4 | 124 | <i>6.114')
    expect(report).toContain('477.150')
    expect(report).not.toMatch(/NaN|undefined|Infinity/)
  }, 30000)
  it('共线性和零残差设计不能发布虚假显著结果', async () => {
    await expect(
      longitudinalReport(
        data.map((r) => ({ ...r, f: 2 * r.t })),
        { ...lmm, controls: ['f'] },
        signal,
      ),
    ).rejects.toThrow('不满秩')
    await expect(
      longitudinalReport(
        data.map((r) => ({ ...r, y: 2 * r.t + 1 })),
        lmm,
        signal,
      ),
    ).rejects.toThrow('完全预测')
  }, 30000)
})
