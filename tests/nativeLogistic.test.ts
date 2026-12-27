import { describe, expect, it, vi } from 'vite-plus/test'

import { logisticReport } from '../src/lib/calculates/logistic'
import { engineFor } from '../src/lib/calculates/task'
import { binaryLogit } from '../src/lib/statistics/regression/binary'

vi.mock('webr', () => {
  throw Error('原生回归不应加载 webR')
})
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
    expect(fit.test[0][1]).toBeCloseTo(-Math.log(3), 9)
    expect(Math.exp(fit.test[1][1])).toBeCloseTo(9, 8)
    expect(fit.test[1][2]).toBeCloseTo(Math.sqrt(2 * (1 / 10 + 1 / 30)), 5)
    expect(fit.likelihood[1]).toBe(1)
    expect(fit.prediction.prob[0]).toBeCloseTo(0.25, 10)
    expect(fit.prediction.counts).toEqual([
      [30, 10],
      [10, 30],
    ])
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
    expect(engineFor(signal)).toBeUndefined()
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
