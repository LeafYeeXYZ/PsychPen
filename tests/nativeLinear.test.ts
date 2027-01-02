import { describe, expect, it } from 'vite-plus/test'

import { factorialReport } from '../src/lib/calculates/factorialReport'
import { ancovaReport, manovaReport } from '../src/lib/calculates/generalLinear'
import { welchAnalysis } from '../src/lib/calculates/robustAnova'

const signal = new AbortController().signal
const cells = Array.from({ length: 25 }, (_, i) => {
  const g = Number(i > 13),
    h = i % 3
  return { g, h, y: g + h + Math.sin(i * 7), t2: g + Math.cos(i * 2), t3: 3 * g + Math.cos(i * 3) }
})

describe('方差分析报告', () => {
  it('Welch 两组比较和多组同时区间使用各自的校正说明', async () => {
    const two = await welchAnalysis(cells, { value: 'y', group: 'g' }, signal)
    expect(two.report).toContain('无需多重校正')
    expect(two.tables[1].headers.at(-2)).toBe('p')
    const three = await welchAnalysis(cells, { value: 'y', group: 'h' }, signal)
    expect(three.report).toContain('同时置信区间')
    expect(three.tables[1].headers.at(-2)).toBe('校正 p')
  })
  it('组间设计报告显示检验结果和交互图，拒绝空单元格', async () => {
    const opt = { factorA: 'g', factorB: 'h', value: 'y', correction: 'holm' as const }
    const { report, chart } = await factorialReport(cells, opt, signal)
    expect(report).toContain('4.24')
    expect(report).toContain('15.28')
    expect(report).toContain('.947')
    expect(chart.categories).toEqual(['0', '1', '2'])
    expect(chart.series).toHaveLength(2)
    await expect(
      factorialReport(
        cells.filter(({ g, h }) => !g || h !== 2),
        opt,
        signal,
      ),
    ).rejects.toThrow('空单元格')
  })
  it('混合设计报告显示各项检验，仅在三个以上测量时点显示球形性', async () => {
    const options = { group: 'g', variables: ['y', 't2', 't3'], correction: 'holm' as const }
    const { report } = await factorialReport(cells, options, signal)
    expect(report).toContain('69.23')
    expect(report).toContain('8.83')
    expect(report).toContain('9.97')
    expect(report).toContain('<i>W</i> = .78')
    expect(report).toContain('ε = .82')
    const two = await factorialReport(cells, { ...options, variables: ['y', 't2'] }, signal)
    expect(two.report).not.toContain('球形性')
  })
  it('组内没有变异或每次测量相差常数时，不把舍入误差当成可检验的效应', async () => {
    const deterministic = cells.map(({ g, h }, i) => {
      const x = (i % 4) * 0.1 + g
      return { g, h, y: 2 * g + h + (g + 1) * (h + 1), x, x2: x + 1, x3: x + 2 }
    })
    const between = await factorialReport(
      deterministic,
      { factorA: 'g', factorB: 'h', value: 'y', correction: 'holm' },
      signal,
    )
    expect(between.report).toContain('误差项缺少变异')
    expect(between.report).not.toMatch(/e\+\d+|NaN|Infinity/)
    const repeated = await factorialReport(
      deterministic,
      { group: 'g', variables: ['x', 'x2', 'x3'], correction: 'holm' },
      signal,
    )
    expect(repeated.report).toContain('误差项缺少变异')
    expect(repeated.report).toContain('无法可靠检验球形性')
    expect(repeated.report).not.toMatch(/e\+\d+|NaN|Infinity/)
  })
  it('整行删除缺失值，分组按数值顺序，条件按所选顺序，保留两个方向的比较', async () => {
    const rows = cells.map((row) => ({ ...row, g: row.g ? 2 : 10 }))
    const { report, chart } = await factorialReport(
      [...rows, { g: 2, h: 1, y: 3, t2: NaN, t3: 2 }],
      { group: 'g', variables: ['t3', 't2', 'y'], correction: 'BH' },
      signal,
    )
    expect(report).toContain('因缺失排除 1 条')
    expect(report).toContain('Benjamini–Hochberg')
    expect(chart.series.map((s) => s.name)).toEqual(['g = 2', 'g = 10'])
    expect(chart.categories).toEqual(['t3', 't2', 'y'])
    expect(report).toContain('| g = 2 | t3 | t2 |')
    expect(report).toContain('| 测量时间 = y | 2 | 10 |')
  })
  it('组内协方差秩不足保留 GG 校正，不将不可估计的配对纳入校正', async () => {
    const rows = cells.map(({ g, y, t2 }) => ({ g, y, t2, copy: y + 1 }))
    const { report } = await factorialReport(
      rows,
      { group: 'g', variables: ['y', 't2', 'copy'], correction: 'bonferroni' },
      signal,
    )
    expect(report).toContain('无法可靠检验球形性')
    expect(report).toContain('ε = .50')
    expect(report).toContain('| — | — | — |')
    expect(report).not.toMatch(/NaN|Infinity/)
  })
  it('先检查比较数、残差自由度与每组完整人数', async () => {
    const two = { factorA: 'g', factorB: 'h', value: 'y', correction: 'holm' as const }
    await expect(
      factorialReport(
        cells.slice(0, 6).map((r, i) => ({ ...r, g: i % 2 })),
        two,
        signal,
      ),
    ).rejects.toThrow('残差自由度')
    await expect(
      factorialReport(
        cells.slice(0, 15),
        { group: 'g', variables: ['y', 't2'], correction: 'holm' },
        signal,
      ),
    ).rejects.toThrow('每组至少')
    await expect(
      factorialReport(
        Array.from({ length: 130 }, (_, i) => ({ g: i, h: i % 2, y: i })),
        two,
        signal,
      ),
    ).rejects.toThrow('10000')
  })
})

const codes = Array.from({ length: 60 }, (_, i) => i % 3)
const x = codes.map((_, i) => Math.sin(i * 0.31) + i / 30)
const w = codes.map((_, i) => (i % 5) * 0.2)
const y = codes.map((g, i) => 0.4 * x[i] + Math.cos(i * 0.71) + (g + 1) * 0.23)
const z = codes.map((_, i) => Math.sin(i * 1.2) + x[i] / 8)
const v = codes.map((_, i) => Math.cos(i * 1.6) + i * 0.1)
const rows = codes.map((g, i) => ({ g, x: x[i], w: w[i], y: y[i], z: z[i], v: v[i] }))
const model = { group: 'g', value: 'y', controls: ['x'], correction: 'holm' as const }

describe('协方差和多元模型报告', () => {
  it('报告显示调整后的组间比较结果', async () => {
    const { report, tables } = await ancovaReport(rows, model, signal)
    expect(report).toContain('.224')
    expect(tables[2].headers.slice(3, 6)).toEqual(['SE', 'df', '95% CI'])
    expect(tables[2].rows[0][4]).toBe(56)
    expect(tables[3].rows[0][5]).toBe(54)
  })
  it('多个协变量剔除缺失行，省略单协变量的重叠区间', async () => {
    const { report } = await ancovaReport(
      [...rows, { ...rows[0], w: NaN }],
      { ...model, controls: ['x', 'w'] },
      signal,
    )
    expect(report).toContain('因缺失排除 1 条')
    expect(report).not.toContain('重叠区间')
  })
  it('单组内协变量恒定时保留共同斜率，无重叠区间时省略条件差值', async () => {
    const { report: singular } = await ancovaReport(
      rows.map((r) => ({ ...r, x: r.g ? r.x : 1 })),
      model,
      signal,
    )
    expect(singular).toContain('斜率齐性尚未验证')
    expect(singular).toContain('调整后均值')
    const { report: disjoint } = await ancovaReport(
      rows.map((r) => ({ ...r, x: r.x + 10 * r.g })),
      model,
      signal,
    )
    expect(disjoint).toContain('无可用的组间重叠区间')
    expect(disjoint).not.toContain('斜率齐性尚未验证')
  })
  it('拒绝共线与过少的有效观测', async () => {
    await expect(
      ancovaReport(
        rows.map((r) => ({ ...r, x: r.g })),
        model,
        signal,
      ),
    ).rejects.toThrow('共线')
    await expect(
      ancovaReport(
        rows.map((r) => ({ ...r, w: 2 * r.x + r.g })),
        { ...model, controls: ['x', 'w'] },
        signal,
      ),
    ).rejects.toThrow('共线')
    await expect(
      manovaReport(
        rows.slice(0, 5),
        { group: 'g', variables: ['y', 'z'], controls: ['x'] },
        signal,
      ),
    ).rejects.toThrow('残差自由度')
  })
  it('多变量报告标记 MANCOVA 和 Holm 后续检验', async () => {
    const { report } = await manovaReport(
      rows,
      { group: 'g', variables: ['y', 'z', 'v'], controls: ['x', 'w'] },
      signal,
    )
    expect(report).toContain('MANCOVA')
    expect(report).toContain('0 <i>n</i> = 20')
    expect(report).toContain('Holm 校正涵盖所有因变量')
    expect(report).toContain('Roy 的近似 F 为上界')
    expect(report).toContain('.619')
  })
  it('分母自由度不为正时报告无法计算近似 F', async () => {
    const { report: limited } = await manovaReport(
      rows.slice(0, 5),
      { group: 'g', variables: ['y', 'z'] },
      signal,
    )
    expect(limited).toContain('无法计算部分统计量的近似 F')
    expect(limited).not.toMatch(/NaN|Infinity/)
  })
  it('任务取消后不返回报告，重试不受影响', async () => {
    for (const job of [
      (s: AbortSignal) =>
        factorialReport(cells, { group: 'g', variables: ['y', 't2', 't3'], correction: 'holm' }, s),
      (s: AbortSignal) =>
        factorialReport(cells, { factorA: 'g', factorB: 'h', value: 'y', correction: 'holm' }, s),
      (s: AbortSignal) => ancovaReport(rows, model, s),
      (s: AbortSignal) => manovaReport(rows, { group: 'g', variables: ['y', 'z'] }, s),
    ]) {
      const controller = new AbortController()
      const task = job(controller.signal)
      controller.abort()
      await expect(task).rejects.toBe(controller.signal.reason)
      await expect(job(controller.signal)).rejects.toBe(controller.signal.reason)
      expect(await job(signal)).toBeTruthy()
    }
  })
})
