import { describe, expect, it, vi } from 'vite-plus/test'

import { multilevelReport, longitudinalReport } from '../src/lib/calculates/mixed'
vi.mock(import('../src/lib/calculates/runMixed'), () => import('./fixtures/mixed'))
const signal = new AbortController().signal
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

describe('原生混合模型与独立 R 公式基准', () => {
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
  })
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
  })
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
  })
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
  })
})

it('随机截距方差为零时接受边界解并给出提示', async () => {
  const raw = Array.from({ length: 60 }, (_, i) => ({ id: Math.floor(i / 3), y: i % 3 }))
  const report = await multilevelReport(raw, { cluster: 'id', y: 'y' }, signal)
  expect(report).toContain('接近边界')
  expect(report).not.toMatch(/NaN|Infinity/)
})
