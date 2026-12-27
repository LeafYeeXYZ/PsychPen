import { describe, expect, it, vi } from 'vite-plus/test'

import { factorialReport } from '../src/lib/calculates/factorialReport'
import { ancovaReport, manovaReport } from '../src/lib/calculates/generalLinear'
import { ancova } from '../src/lib/statistics/anova/ancova'
import { manova } from '../src/lib/statistics/anova/manova'

vi.mock('webr', () => {
  throw new Error('一般线性模型不应加载 webR')
})
const signal = new AbortController().signal
const pause = () => Promise.resolve()
const cells = Array.from({ length: 25 }, (_, i) => {
  const g = Number(i > 13),
    h = i % 3
  return { g, h, y: g + h + Math.sin(i * 7), t2: g + Math.cos(i * 2), t3: 3 * g + Math.cos(i * 3) }
})

describe('原生方差分析', () => {
  it('不平衡 2×3 组间设计使用 III 型平方和和共同误差项', async () => {
    const opt = { factorA: 'g', factorB: 'h', value: 'y', correction: 'holm' as const }
    const { report, chart } = await factorialReport(cells, opt, signal)
    expect(report).toContain('4.241')
    expect(report).toContain('15.275') // 独立按各水平调和平均样本量加权得到 15.275471623447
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
  it('混合设计的球形性、时间和交互项参考多元线性模型的正交对比', async () => {
    const options = { group: 'g', variables: ['y', 't2', 't3'], correction: 'holm' as const }
    const { report } = await factorialReport(cells, options, signal)
    expect(report).toContain('69.234')
    expect(report).toContain('8.828')
    expect(report).toContain('9.971')
    expect(report).toContain('W = <i>.778</i>')
    expect(report).toContain('ε = <i>.818</i>')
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
    expect(repeated.report).toContain('W = —')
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
    expect(report).toContain('ε = <i>.500</i>')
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

describe('协方差和多元模型与独立 R 结果对照', () => {
  it('调整均值、共同斜率、条件差值和各自的置信区间', async () => {
    const fit = await ancova(codes, 3, [x], y, pause)
    expect(fit.main.f).toBeCloseTo(1.65086510387, 10)
    expect(fit.slope?.p).toBeCloseTo(0.9842112907, 9)
    expect(fit.means[0].value).toBeCloseTo(0.6298433884, 9)
    expect(fit.means[0].low).toBeCloseTo(0.3007172543, 9)
    expect(fit.pairs[1].se).toBeCloseTo(0.2324032474, 9)
    expect(fit.pairs[1].high).toBeCloseTo(0.04329812096, 9)
    expect(fit.simple).toHaveLength(9)
    expect(fit.simple[3].point).toBeCloseTo(1.0191401923, 9)
    expect(fit.simple[3].difference).toBeCloseTo(-0.2081314172, 9)
    expect(fit.simple[3].low).toBeCloseTo(-0.6831495713, 9)
    expect(await ancovaReport(rows, model, signal)).toContain('.224')
  })
  it('多协变量联合交互检验与单变量后续检验使用相同的完整样本', async () => {
    const fit = await ancova(codes, 3, [x, w], y, pause)
    expect(fit.slope).toMatchObject({ df1: 4, df2: 51 })
    expect(fit.slope?.f).toBeCloseTo(0.1235204341, 9)
    expect(fit.main.f).toBeCloseTo(1.6238445935, 9)
    expect(fit.simple).toEqual([])
    const report = await ancovaReport(
      [...rows, { ...rows[0], w: NaN }],
      { ...model, controls: ['x', 'w'] },
      signal,
    )
    expect(report).toContain('因缺失排除 1 条')
    expect(report).not.toContain('重叠区间')
    const mult = await manova(codes, 3, [x, w], [y, z, v], pause)
    expect(mult.uni[0]).toEqual(fit.main)
  })
  it('单组内协变量恒定时保留共同斜率，无重叠区间时省略条件差值', async () => {
    const singular = await ancovaReport(
      rows.map((r) => ({ ...r, x: r.g ? r.x : 1 })),
      model,
      signal,
    )
    expect(singular).toContain('斜率齐性尚未验证')
    expect(singular).toContain('调整后均值')
    const disjoint = await ancovaReport(
      rows.map((r) => ({ ...r, x: r.x + 10 * r.g })),
      model,
      signal,
    )
    expect(disjoint).toContain('无可用的组间重叠区间')
    expect(disjoint).not.toContain('斜率齐性尚未验证')
  })
  it('拒绝共线、无残差与过少的有效观测', async () => {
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
      manova(codes, 3, [x], [y, y.map((t, i) => 2 * t + codes[i] + x[i])], pause),
    ).rejects.toThrow('残差秩')
    await expect(
      manovaReport(
        rows.slice(0, 5),
        { group: 'g', variables: ['y', 'z'], controls: ['x'] },
        signal,
      ),
    ).rejects.toThrow('残差自由度')
    const g = Array.from({ length: 12000 }, (_, i) => i % 3)
    const u = g.map((_, i) => i % 11)
    await expect(
      ancova(
        g,
        3,
        [u],
        g.map((a, i) => 3 * u[i] + a + 2),
        pause,
      ),
    ).rejects.toThrow('残差缺少变异')
  })
  it('较大原点下保留均值差、条件差和标准误', async () => {
    const g = codes.slice(1)
    const predictor = g.map((_, i) => i % 11)
    const response = g.map((a, i) => 3 * predictor[i] + a + 2 + (i % 7))
    const fit = await ancova(g, 3, [predictor], response, pause)
    const shifted = await ancova(
      g,
      3,
      [predictor.map((t) => t + 1e15)],
      response.map((t) => t - 1e15),
      pause,
    )
    expect(shifted.pairs).toEqual(fit.pairs)
    expect(shifted.simple.map((t) => [t.difference, t.se])).toEqual(
      fit.simple.map((t) => [t.difference, t.se]),
    )
  })
  it('四种多元检验、Holm 后续检验、协变量与量纲变换', async () => {
    const plain = await manova(codes, 3, [], [y, z, v], pause)
    const adjusted = await manova(codes, 3, [x, w], [y, z, v], pause)
    const scaled = await manova(
      codes,
      3,
      [x, w],
      [z.map((t) => t * 1e-10), v, y.map((t) => t * 1e6)],
      pause,
    )
    for (const [i, expected] of [0.7913657385, 0.7930278547, 0.7948789435, 0.3727035423].entries())
      expect(plain.mult[i].p).toBeCloseTo(expected, 9)
    for (const [i, expected] of [
      0.05833680434, 0.94169805445, 0.06187448991, 0.06127033219,
    ].entries()) {
      expect(adjusted.mult[i].value).toBeCloseTo(expected, 9)
      expect(scaled.mult[i].value).toBeCloseTo(expected, 9)
      expect(scaled.mult[i].p).toBeCloseTo(adjusted.mult[i].p, 10)
    }
    const report = await manovaReport(
      rows,
      { group: 'g', variables: ['y', 'z', 'v'], controls: ['x', 'w'] },
      signal,
    )
    expect(report).toContain('MANCOVA')
    expect(report).toContain('.619')
  })
  it('组别只有一个自由度时四个近似 F 相同，分母自由度不为正时不显示虚假检验', async () => {
    const g = codes.map((a) => a % 2)
    const fit = await manova(g, 2, [], [y, z, v], pause)
    for (const row of fit.mult) expect(row.f).toBeCloseTo(fit.mult[0].f, 12)
    const limited = await manovaReport(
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
