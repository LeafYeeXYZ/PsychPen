import { describe, expect, it, vi } from 'vite-plus/test'

import { multilevelReport, longitudinalReport } from '../src/lib/calculates/mixed'
import { sheetText } from '../src/lib/publication/book'
import { hlm, lmm, schools, sleep } from './fixtures/longitudinal'

vi.mock(import('../src/lib/calculates/runMixed'), () => import('./fixtures/mixed'))
const signal = new AbortController().signal

describe('原生混合模型与独立 R 公式基准', () => {
  it('同一样本的零模型、分解与跨层交互', async () => {
    const { report: result, tables } = await multilevelReport(
      [...schools, { School: 1 }],
      hlm,
      signal,
    )
    expect(result).toContain('排除 1 条')
    expect(result).toContain('ICC = .18')
    expect(result).toContain('SES（组内） | 2.189')
    expect(result).toContain('SES（组均值） | 5.703')
    expect(result).toContain('SES（组内） × fraction | 0.396')
    expect(result).toContain('46570.30')
    expect(tables).toHaveLength(2)
    const fixed = sheetText(tables[1], true).split('\n')
    expect(fixed[0]).toContain('95% CI 下限\t95% CI 上限')
    const [, b, , , , p, lo, hi] = fixed[2].split('\t')
    expect(Number(b)).toBeCloseTo(2.189, 3)
    expect(Number(b)).not.toBe(2.189)
    expect(Number(p)).toBeLessThan(0.001)
    expect(Number(lo)).toBeLessThan(Number(b))
    expect(Number(hi)).toBeGreaterThan(Number(b))
    const { report: baseline } = await multilevelReport(
      schools,
      { y: 'MathAch', cluster: 'School' },
      signal,
    )
    expect(baseline).toContain('47122.79')
  })
  it('随机斜率与组间轨迹，交换参照组后方向翻转', async () => {
    const opt = { ...lmm, random: 'slope' as const }
    const { report, chart, tables } = await longitudinalReport(sleep, opt, signal)
    expect(report).toContain('1570.93')
    expect(report).toContain('Days × slow［1］ | 3.312')
    expect(report).toContain('随机斜率方差 | 41.427')
    expect(chart.series[0].data[0]).toEqual([1, expect.closeTo(272.283866, 4)])
    expect(tables).toHaveLength(3)
    expect(sheetText(tables[2], true).split('\n')[1].split('\t').slice(1, 3).map(Number)).toEqual(
      chart.series[0].data[0],
    )
    const other = await longitudinalReport(sleep, { ...opt, reference: '1' }, signal)
    expect(other.report).toContain('Days × slow［0］ | -3.312')
    expect(other.chart.series[1].data[0]).toEqual([1, expect.closeTo(272.283866, 4)])
  })
  it('分类时间、AR(1) 和 ML，交互检验匹配 anova.lme 的八自由度联合检验', async () => {
    const { report, tables } = await longitudinalReport(
      sleep,
      { ...lmm, timeMode: 'factor', method: 'ML', residual: 'ar1' },
      signal,
    )
    expect(tables[0].rows.at(-1)).toMatchObject(['AR(1) 系数', { value: expect.closeTo(0.662, 3) }])
    expect(tables[2].rows.find(([term]) => term === 'Days × slow')?.slice(0, 4)).toMatchObject([
      'Days × slow',
      8,
      128,
      { value: expect.closeTo(1.309, 3) },
    ])
    expect(report).toContain('逐项区间')
    expect(report).toContain('1599.02')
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
  const { report } = await multilevelReport(raw, { cluster: 'id', y: 'y' }, signal)
  expect(report).toContain('接近边界')
  expect(report).not.toMatch(/NaN|Infinity/)
})
