import { describe, expect, it } from 'vite-plus/test'

import { mixedAnova, twoWayAnova } from '../src/anova'
import { ancova } from '../src/core/anova/ancova'
import { manova } from '../src/core/anova/manova'

describe('两因素方差分析', () => {
  const group = Array.from({ length: 25 }, (_, i) => Number(i > 13))
  const condition = group.map((_, i) => i % 3)
  const response = group.map((g, i) => g + condition[i] + Math.sin(i * 7))

  it('不平衡 2×3 组间设计使用 III 型平方和和共同误差项', async () => {
    const {
      main: [a, b, interaction],
    } = await twoWayAnova(response, group, condition)
    expect(a.f).toBeCloseTo(4.241, 3)
    expect(b.f).toBeCloseTo(15.275471623447, 11)
    expect(interaction.p).toBeCloseTo(0.947, 3)
    expect(b.mse).toBe(a.mse)
    expect(interaction.mse).toBe(a.mse)
  })

  it('混合设计的球形性、时间和交互项与正交对比结果一致', async () => {
    const t2 = group.map((g, i) => g + Math.cos(i * 2))
    const t3 = group.map((g, i) => 3 * g + Math.cos(i * 3))
    const { main, sphericity } = await mixedAnova([response, t2, t3], group)
    expect(main[0].f).toBeCloseTo(69.234, 3)
    expect(main[1].f).toBeCloseTo(8.828, 3)
    expect(main[2].f).toBeCloseTo(9.971, 3)
    expect(sphericity?.w).toBeCloseTo(0.778, 3)
    expect(sphericity?.gg).toBeCloseTo(0.818, 3)
  })
})

const pause = () => Promise.resolve()
const codes = Array.from({ length: 60 }, (_, i) => i % 3)
const x = codes.map((_, i) => Math.sin(i * 0.31) + i / 30)
const w = codes.map((_, i) => (i % 5) * 0.2)
const y = codes.map((g, i) => 0.4 * x[i] + Math.cos(i * 0.71) + (g + 1) * 0.23)
const z = codes.map((_, i) => Math.sin(i * 1.2) + x[i] / 8)
const v = codes.map((_, i) => Math.cos(i * 1.6) + i * 0.1)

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
  })
  it('多协变量联合交互检验与单变量后续检验使用相同的完整样本', async () => {
    const fit = await ancova(codes, 3, [x, w], y, pause)
    expect(fit.slope).toMatchObject({ df1: 4, df2: 51 })
    expect(fit.slope?.f).toBeCloseTo(0.1235204341, 9)
    expect(fit.main.f).toBeCloseTo(1.6238445935, 9)
    expect(fit.simple).toEqual([])
    const mult = await manova(codes, 3, [x, w], [y, z, v], pause)
    expect(mult.uni[0]).toEqual(fit.main)
  })
  it('拒绝残差秩不足和残差无变异的模型', async () => {
    await expect(
      manova(codes, 3, [x], [y, y.map((t, i) => 2 * t + codes[i] + x[i])], pause),
    ).rejects.toThrow('残差秩')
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
  it('四种多元检验、协变量与量纲变换', async () => {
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
  })
  it('组别只有一个自由度时四种近似 F 相同', async () => {
    const g = codes.map((a) => a % 2)
    const fit = await manova(g, 2, [], [y, z, v], pause)
    for (const row of fit.mult) expect(row.f).toBeCloseTo(fit.mult[0].f, 12)
  })
})
