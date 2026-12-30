import { describe, expect, it } from 'vite-plus/test'

import { binaryLogit } from '../src/core/regression/binary'
import { categoricalLogit } from '../src/core/regression/categorical'

const pause = () => Promise.resolve()
const rows = Array.from({ length: 80 }, (_, i) => ({
  g: i < 40 ? 'A' : 'B',
  y: Number(i % 40 < (i < 40 ? 10 : 30)),
  x: i % 7,
}))
const y = rows.map((r) => r.y),
  x = rows.map((r) => r.x),
  g = rows.map((r) => Number(r.g === 'B'))

describe('二元 Logistic', () => {
  it('只有一个分类变量时，优势比、概率和分类表可以从频数直接核对', async () => {
    const fit = await binaryLogit(y, [g], 0, pause)
    expect(fit.test[0][1]).toBeCloseTo(-Math.log(3), 12)
    expect(Math.exp(fit.test[1][1])).toBeCloseTo(9, 12)
    expect(fit.test[1][2]).toBeCloseTo(Math.sqrt(2 * (1 / 10 + 1 / 30)), 12)
    expect(fit.likelihood[1]).toBe(1)
    expect(fit.prediction.prob[0]).toBeCloseTo(0.25, 10)
    expect(fit.prediction.counts).toEqual([
      [30, 10],
      [10, 30],
    ])
  })
  it('不均衡事件的系数和标准误均与分组解析解一致', async () => {
    const group = Array.from({ length: 200 }, (_, i) => Number(i >= 120))
    const event = group.map((_, i) => Number(i < 3 || i >= 137))
    const fit = await binaryLogit(event, [group], 0, pause)
    const a = Math.log(3 / 117)
    const variance = 1 / 3 + 1 / 117
    expect(fit.test[0][1]).toBeCloseTo(a, 12)
    expect(fit.test[0][2]).toBeCloseTo(Math.sqrt(variance), 12)
    expect(fit.test[1][1]).toBeCloseTo(Math.log(63 / 17) - a, 12)
    expect(fit.test[1][2]).toBeCloseTo(Math.sqrt(variance + 1 / 63 + 1 / 17), 12)
    const half = 1.959963984540054 * Math.sqrt(variance)
    for (const [i, value] of [a, a - half, a + half].entries())
      expect(fit.prediction.prob[i]).toBeCloseTo(1 / (1 + Math.exp(-value)), 12)
  })
  it('近共线时用加权 QR 保持预测和分类结果', async () => {
    const fit = await binaryLogit(y, [x, g], 2, pause)
    const near = await binaryLogit(y, [x, x.map((v, i) => v + g[i] / 1024)], 2, pause)
    expect(near.test[2][1] / 1024).toBeCloseTo(fit.test[2][1], 10)
    expect(near.test[2][2] / 1024).toBeCloseTo(fit.test[2][2], 10)
    expect(near.prediction.counts).toEqual(fit.prediction.counts)
    for (const [i, prob] of fit.prediction.prob.entries())
      expect(near.prediction.prob[i]).toBeCloseTo(prob, 10)
  })
  it('预测使用完整协方差，数值列平移和缩放不改变预测及其区间', async () => {
    const a = await binaryLogit(y, [x, g], 1, pause)
    const b = await binaryLogit(y, [x.map((v) => v * 1000 + 1e8), g], 1, pause)
    const c = await binaryLogit(
      y.map((v) => 1 - v),
      [x, g],
      1,
      pause,
    )
    expect(b.test[1][1] * 1000).toBeCloseTo(a.test[1][1], 10)
    expect(b.test[1][2] * 1000).toBeCloseTo(a.test[1][2], 10)
    const prob = a.prediction.prob
    for (const j of [0, 1, 2]) {
      expect(b.prediction.prob[j]).toBeCloseTo(prob[j], 10)
      expect(c.prediction.prob[j]).toBeCloseTo(1 - prob[j === 0 ? 0 : 3 - j], 10)
    }
    expect(a.likelihood[0]).toBeCloseTo(c.likelihood[0], 10)
    expect(a.prediction.counts).toEqual(b.prediction.counts)
  })
  it('0.5 的平局归入事件，行顺序不影响整组计数', async () => {
    for (const data of [rows, rows.toReversed()]) {
      const fit = await binaryLogit(
        data.map((_, i) => i % 2),
        [data.map((r) => Number(r.g === 'A'))],
        0,
        pause,
      )
      expect(fit.prediction.counts).toEqual([
        [0, 40],
        [0, 40],
      ])
      expect(fit.likelihood[0]).toBeCloseTo(0, 10)
    }
  })
  it('拒绝常量、秩亏、完全分离和准完全分离', async () => {
    for (const columns of [[x, x.map((v) => 2 * v + 1)], [g.map(() => 1)]]) {
      await expect(binaryLogit(y, columns, columns.length, pause)).rejects.toThrow('共线性')
    }
    await expect(binaryLogit(g, [g], 0, pause)).rejects.toThrow('分离')
    await expect(
      binaryLogit(
        y.map((v, i) => g[i] || v),
        [g],
        0,
        pause,
      ),
    ).rejects.toThrow('分离')
  })
  it('迭代中响应取消信号', async () => {
    const controller = new AbortController()
    controller.abort()
    let times = 0
    await expect(
      binaryLogit(y, [x, g], 1, () => {
        if (++times === 6) controller.signal.throwIfAborted()
        return Promise.resolve()
      }),
    ).rejects.toBe(controller.signal.reason)
  })
})
const levels = [-1, 2, 10]
const survey = Array.from({ length: 180 }, (_, i) => ({
  category: levels[(i + (i % 5) + Number(i % 7 === 1)) % 3],
  score: Math.sin(i * 0.31) + i / 150,
  group: i % 2 ? '乙' : '甲',
  id: i % 3,
}))
const y3 = survey.map((r) => levels.indexOf(r.category)),
  x3 = survey.map((r) => r.score),
  g3 = survey.map((r) => Number(r.group === '乙'))

describe('有序与多项 Logistic', () => {
  it('均衡类别下有序阈值用累计频率的 logit，多项使用首类为基准', async () => {
    const d = survey.map((r) => r.id)
    const a = await categoricalLogit(d, [g3], 3, true, pause)
    expect(a.likelihood[0]).toBeCloseTo(0, 10)
    expect(a.likelihood[1]).toBe(1)
    expect(a.test.map((r) => r[1])).toEqual([0, -Math.log(2), Math.log(2)])
    const b = await categoricalLogit(d, [g3], 3, false, pause)
    expect(b.likelihood[1]).toBe(2)
    expect(b.test.map((r) => r[0])).toEqual([1, 1, 2, 2])
    expect(b.test.map((r) => r[1])).toEqual([0, 0, 0, 0])
    expect(b.test[0][2]).toBeCloseTo(Math.sqrt(2 / 30), 12)
    expect(b.test[1][2]).toBeCloseTo(Math.sqrt(4 / 30), 12)
  })
  it('在二组频数表上直接核对比例优势方向与相对风险比', async () => {
    // The cumulative odds at the two cutpoints are 1:1 and 3:1 in group 0, 1:3 and 1:1 in group 1.
    const d = [60, 30, 30, 30, 30, 60].flatMap((n, j) => Array<number>(n).fill(j % 3))
    const xg = d.map((_, i) => Number(i >= 120))
    const a = await categoricalLogit(d, [xg], 3, true, pause)
    expect(a.test[0][1]).toBeCloseTo(Math.log(3), 11)
    expect(a.test[1][1]).toBeCloseTo(0, 11)
    expect(a.test[2][1]).toBeCloseTo(Math.log(3), 11)
    const m = await categoricalLogit(d, [xg], 3, false, pause)
    expect(m.test[1][1]).toBeCloseTo(Math.log(2), 11)
    expect(m.test[3][1]).toBeCloseTo(Math.log(4), 11)
  })
  it('最后一步按两组频数的解析解核对阈值、截距和斜率', async () => {
    // Reversing the counts gives equal odds ratios at both cutpoints, so both models fit exactly.
    const d = [4, 12, 2, 2, 12, 4].flatMap((n, j) => Array<number>(n).fill(j % 3))
    const group = d.map((_, i) => Number(i >= 18))
    const ordinal = await categoricalLogit(d, [group], 3, true, pause)
    const multi = await categoricalLogit(d, [group], 3, false, pause)
    const odds = [16 / 7, 4 / 14, 16 / 2]
    const risks = [12 / 4, 2, 2 / 4, 4]
    odds.forEach((v, i) => expect(ordinal.test[i][1]).toBeCloseTo(Math.log(v), 14))
    risks.forEach((v, i) => expect(multi.test[i][1]).toBeCloseTo(Math.log(v), 14))
    expect(multi.test[2][2]).toBeCloseTo(Math.sqrt(1 / 2 + 1 / 4), 14)
  })
  it('反转等级后斜率反号且阈值按相反顺序变换', async () => {
    const a = await categoricalLogit(y3, [x3, g3], 3, true, pause)
    const b = await categoricalLogit(
      y3.map((v) => 2 - v),
      [x3, g3],
      3,
      true,
      pause,
    )
    for (const [j, r] of b.test.entries()) {
      const other = a.test[j < 2 ? j : 5 - j]
      expect(r[1]).toBeCloseTo(-other[1], 10)
      expect(r[2]).toBeCloseTo(other[2], 10)
    }
    expect(a.test[2][1]).toBeLessThan(a.test[3][1])
  })
  it('更换多项结果的参照类别相当于系数作差', async () => {
    const a = await categoricalLogit(y3, [x3, g3], 3, false, pause)
    const b = await categoricalLogit(
      y3.map((v) => (v + 2) % 3),
      [x3, g3],
      3,
      false,
      pause,
    )
    for (let j = 0; j < 3; j++) {
      expect(b.test[j][1]).toBeCloseTo(a.test[j + 3][1] - a.test[j][1], 10)
      expect(b.test[j + 3][1]).toBeCloseTo(-a.test[j][1], 10)
      expect(b.test[j + 3][2]).toBeCloseTo(a.test[j][2], 10)
    }
    expect(a.likelihood[0]).toBeCloseTo(b.likelihood[0], 10)
  })
  for (const ordered of [true, false]) {
    const kind = ordered ? 'ordinal' : 'multinomial'
    it(kind + ' 的平移与缩放不改变模型似然和标准化检验', async () => {
      const a = await categoricalLogit(y3, [x3, g3], 3, ordered, pause)
      const b = await categoricalLogit(y3, [x3.map((v) => v * 20 + 120), g3], 3, ordered, pause)
      const slopes = ordered ? [0] : [1, 4]
      for (const j of slopes) {
        expect(b.test[j][1] * 20).toBeCloseTo(a.test[j][1], 10)
        expect(b.test[j][2] * 20).toBeCloseTo(a.test[j][2], 10)
        expect(b.test[j][4]).toBeCloseTo(a.test[j][4], 10)
      }
      a.likelihood.forEach((v, j) => expect(b.likelihood[j]).toBeCloseTo(v, 10))
    })
    it(kind + ' 拒绝秩亏和分类稀疏导致的分离', async () => {
      await expect(categoricalLogit(y3, [x3, x3], 3, ordered, pause)).rejects.toThrow('共线')
      await expect(categoricalLogit(y3, [y3], 3, ordered, pause)).rejects.toThrow('分离')
      await expect(
        categoricalLogit(
          y3.map((v, i) => (g3[i] ? 0 : v)),
          [g3],
          3,
          ordered,
          pause,
        ),
      ).rejects.toThrow('分离')
    })
    it(kind + ' 支持高类别数', async () => {
      const d = Array.from({ length: 400 }, (_, i) => i % 20)
      const fit = await categoricalLogit(
        d,
        [d.map((_, i) => Math.floor(i / 20))],
        20,
        ordered,
        pause,
      )
      expect(fit.test).toHaveLength(ordered ? 20 : 38)
      expect(fit.test.flat().every(Number.isFinite)).toBe(true)
    })
  }
})
