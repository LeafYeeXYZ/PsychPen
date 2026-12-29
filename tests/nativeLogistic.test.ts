import { describe, expect, it } from 'vite-plus/test'

import { binaryLogit } from '../packages/psychpen/src/core/regression/binary'
import { categoricalLogit } from '../packages/psychpen/src/core/regression/categorical'
import { logisticReport } from '../src/lib/calculates/logistic'

const signal = new AbortController().signal
const pause = () => Promise.resolve()
const options = { kind: 'binary' as const, y: 'y', factor: 'g' }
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
  it('重新选择事件和参照组，报告排除缺失行、编码、区间和记录来源', async () => {
    const data = [...rows, { g: 'C', y: undefined }, { g: undefined, y: 0 }]
    const first = await logisticReport(data, options, signal)
    expect(first).toContain('纳入 80 条完整记录，因缺失排除 2 条')
    expect(first).toContain('事件为 1，对照为 0')
    expect(first).toContain('g = B')
    expect(first).toContain('预测概率为 <i>.250')
    const second = await logisticReport(data, { ...options, reference: 'B' }, signal)
    expect(second).toContain('预测概率为 <i>.750')
    expect(second).toContain('g = A')
    const reversed = await logisticReport(data, { ...options, reference: 'B', event: '0' }, signal)
    expect(reversed).toContain('事件为 0，对照为 1')
    expect(reversed).toContain('预测概率为 <i>.250')
    expect(reversed).toContain('95% CI')
    await expect(logisticReport(data, { ...options, reference: 'C' }, signal)).rejects.toThrow(
      '参照水平',
    )
    await expect(logisticReport(data, { ...options, event: '2' }, signal)).rejects.toThrow(
      '指定事件',
    )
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
  it('运行前及迭代中均可取消，重试不复用旧状态', async () => {
    const controller = new AbortController()
    const job = logisticReport(rows, options, controller.signal)
    controller.abort()
    await expect(job).rejects.toBe(controller.signal.reason)
    await expect(logisticReport(rows, options, controller.signal)).rejects.toBe(
      controller.signal.reason,
    )
    let times = 0
    await expect(
      binaryLogit(y, [x, g], 1, () => {
        if (++times === 6) controller.signal.throwIfAborted()
        return Promise.resolve()
      }),
    ).rejects.toBe(controller.signal.reason)
    expect(await logisticReport(rows, options, signal)).toContain('样本内分类')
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
  it('有序结果按数值升序，反转等级后斜率反号且阈值按相反顺序变换', async () => {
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
    const out = await logisticReport(
      survey,
      { kind: 'ordinal', y: 'category', x: ['score'], factor: 'group', reference: '乙' },
      signal,
    )
    expect(out).toContain('从低到高为 -1、2、10')
    expect(out).toContain('阈值 -1 / 2')
    expect(out).toContain('阈值 2 / 10')
    expect(out).toContain('参照水平为 乙')
    expect(out).not.toContain('样本内分类')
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
    const out = await logisticReport(
      survey,
      { kind: 'multinomial', y: 'category', x: ['score'] },
      signal,
    )
    expect(out).toContain('以 -1 为参照类别')
    expect(out).toContain('相对风险比')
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
    it(kind + ' 拒绝秩亏、分类稀疏导致的分离与不合适的水平数', async () => {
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
      await expect(
        logisticReport(survey, { kind, y: 'group', x: ['score'] }, signal),
      ).rejects.toThrow('三个水平')
      await expect(logisticReport(survey, { kind, y: 'score', x: ['id'] }, signal)).rejects.toThrow(
        '最多支持',
      )
    })
    it(kind + ' 的高类别数、取消和重试', async () => {
      const d = Array.from({ length: 400 }, (_, i) => i % 20)
      const controller = new AbortController()
      const job = logisticReport(survey, { kind, y: 'category', x: ['score'] }, controller.signal)
      controller.abort()
      await expect(job).rejects.toBe(controller.signal.reason)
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
  it('有序结果拒绝文字等级，多项允许类别名称和缺失行剔除', async () => {
    const text = survey.map((r) => ({ ...r, label: ['A', 'B', 'C'][r.id] }))
    const opts = { y: 'label', x: ['score'] }
    await expect(logisticReport(text, { kind: 'ordinal', ...opts }, signal)).rejects.toThrow('数值')
    const result = await logisticReport(
      [...text, { label: 'D' }],
      { kind: 'multinomial', ...opts },
      signal,
    )
    expect(result).toContain('因缺失排除 1 条')
    expect(result).toContain('以 A 为参照类别')
  })
})
