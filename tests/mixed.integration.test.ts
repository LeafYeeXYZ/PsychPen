import { describe, expect, it, vi } from 'vite-plus/test'

import { multilevelReport, longitudinalReport } from '../src/lib/calculates/mixed'
import { hlm, lmm, schools, sleep } from './fixtures/longitudinal'

vi.mock(import('../src/lib/calculates/runMixed'), () => import('./fixtures/mixed'))
const signal = new AbortController().signal

describe('原生混合模型与独立 R 公式基准', () => {
  it('同一样本的零模型、分解与跨层交互', async () => {
    const result = await multilevelReport([...schools, { School: 1 }], hlm, signal)
    expect(result).toContain('排除 1 条')
    expect(result).toContain('ICC = <i>.180')
    expect(result).toContain('SES（组内） | <i>2.189')
    expect(result).toContain('SES（组均值） | <i>5.703')
    expect(result).toContain('SES（组内） × fraction | <i>.396')
    expect(result).toContain('46570.296')
    const baseline = await multilevelReport(schools, { y: 'MathAch', cluster: 'School' }, signal)
    expect(baseline).toContain('47122.793')
  })
  it('随机斜率与组间轨迹，交换参照组后方向翻转', async () => {
    const opt = { ...lmm, random: 'slope' as const }
    const { report, chart } = await longitudinalReport(sleep, opt, signal)
    expect(report).toContain('1570.930')
    expect(report).toContain('Days × slow［1］ | <i>3.312')
    expect(report).toContain('随机斜率方差 | <i>41.427')
    expect(chart.series[0].data[0]).toEqual([1, expect.closeTo(272.283866, 4)])
    const other = await longitudinalReport(sleep, { ...opt, reference: '1' }, signal)
    expect(other.report).toContain('Days × slow［0］ | <i>-3.312')
    expect(other.chart.series[1].data[0]).toEqual([1, expect.closeTo(272.283866, 4)])
  })
  it('分类时间、AR(1) 和 ML，交互检验匹配 anova.lme 的八自由度联合检验', async () => {
    const { report } = await longitudinalReport(
      sleep,
      { ...lmm, timeMode: 'factor', method: 'ML', residual: 'ar1' },
      signal,
    )
    expect(report).toContain('AR(1) 系数 | <i>.662')
    expect(report).toContain('Days × slow | 8 | 128 | <i>1.309')
    expect(report).toContain('1599.020')
    expect(report).not.toMatch(/NaN|undefined|Infinity/)
  })
  it('共线性和零残差设计不能发布虚假显著结果', async () => {
    await expect(
      longitudinalReport(
        sleep.map((r) => ({ ...r, f: 2 * r.Days })),
        { ...lmm, controls: ['f'] },
        signal,
      ),
    ).rejects.toThrow('不满秩')
    await expect(
      longitudinalReport(
        sleep.map((r) => ({ ...r, Reaction: 2 * r.Days + 1 })),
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
