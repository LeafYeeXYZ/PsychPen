import { describe, expect, it, vi } from 'vite-plus/test'

import { adjust } from '../src/lib/calculates/adjust'
import { shapiroReport } from '../src/lib/calculates/associations'
import { iccReport } from '../src/lib/calculates/measurement'
import { repeatedAnalysis } from '../src/lib/calculates/robustAnova'
import { shapiroWilk } from '../src/lib/statistics/nonparam/shapiro'
import { intraclass } from '../src/lib/statistics/reliability/icc'

vi.mock('webr', () => {
  throw new Error('这些方法不应加载 webR')
})
const signal = new AbortController().signal

describe('Shapiro–Wilk', () => {
  it('与 R 一致，覆盖小样本系数的分界和 5000 个观测的极小尾概率', () => {
    const test = shapiroWilk()
    for (const [n, w, p] of [
      [3, 0.88753507407626, 0.34685654799658],
      [4, 0.90422683001445, 0.45235613625108],
      [5, 0.87770703999206, 0.29904926637468],
      [6, 0.92062973198276, 0.50990804778237],
      [11, 0.93372666171664, 0.44976997046916],
      [12, 0.94557489671772, 0.57345514757282],
      [5000, 0.95494635495818, 9.6972783634249e-37],
    ]) {
      const values = Array.from({ length: n }, (_, i) => Math.sin(i + 1) + (i + 1) / 15)
      const result = test(values)
      expect(result.w).toBeCloseTo(w, 11)
      expect(result.p / p).toBeCloseTo(1, 8)
    }
  })

  it('不修改输入，允许并列值与极小量纲，拒绝常量或无效样本量', () => {
    const test = shapiroWilk()
    const input = [3, 1, 1, 7, 4]
    const result = test(input)
    expect(input).toEqual([3, 1, 1, 7, 4])
    expect(test(input.map((x) => x * 1e-150)).w).toBeCloseTo(result.w, 13)
    expect(test([-1e308, 0, 1e308])).toEqual({ w: 1, p: 1 })
    expect(test([1, 1, 2]).p).toBeCloseTo(0, 14)
    expect(() => test([1, 1, 1])).toThrow('变异')
    expect(() => test([1, 2])).toThrow('5000')
    expect(() => test(Array(5001).fill(0))).toThrow('5000')
  })

  it('分组按数值排序，缺失逐列或逐组排除', async () => {
    const data = [1, 2, 3, 4, 5, 6].map((x, i) => ({
      x,
      y: i ? 3 * i : undefined,
      g: i < 3 ? 10 : 2,
    }))
    const groups = await shapiroReport(
      [...data, { y: 7, g: 2 }],
      { variables: ['x'], group: 'g' },
      signal,
    )
    expect(groups).toMatch(/\| 2 \| 3 \|[\s\S]*\| 10 \| 3 \|/)
    const columns = await shapiroReport(data, { variables: ['x', 'y'] }, signal)
    expect(columns).toMatch(/\| x \| 6 \|[\s\S]*\| y \| 5 \|/)
  })
})

describe('评分与重复测量', () => {
  const a = [3, 1, 2, 4, 6],
    b = [1, 1, 3, 3, 5],
    c = [4, 5, 2, 1, 3]
  const data = a.map((value, i) => ({ a: value, b: b[i], c: c[i] }))
  it('六种 ICC 允许负一致性，双向随机模型的区间另用近似自由度', () => {
    const result = intraclass([a, b, c])
    const expected = [
      0.0460251046025, -0.0201342281879, -0.0166666666667, 0.1264367816092, -0.0629370629371,
      -0.051724137931,
    ]
    result.forEach((value, i) => expect(value.icc).toBeCloseTo(expected[i], 11))
    expect(result[1].p).toBeCloseTo(0.48302989822, 11)
    expect(result[4].low).toBeCloseTo(-44.293049015728, 9)
    expect(result[4].high).toBeCloseTo(0.900776322777, 11)
    const report = iccReport([...data, { a: 3, b: 1 }], { variables: ['a', 'b', 'c'] }, signal)
    expect(report).toContain('因缺失排除 1 条')
    expect(report).not.toContain('webR')
  })

  it('区别完全一致、固定偏移与没有变异的评分', () => {
    for (const row of intraclass([a, a]))
      expect(row).toMatchObject({ icc: 1, f: Infinity, p: 0, low: 1, high: 1 })
    const offset = intraclass([a, a.map((v) => v + 3)])
    expect(offset[1].icc).toBeLessThan(1)
    expect(offset[2].icc).toBe(1)
    expect(() =>
      intraclass([
        [1, 1, 1],
        [3, 3, 3],
      ]),
    ).toThrow('变异')
    expect(() => intraclass([a, b.slice(1)])).toThrow('完整')
  })

  it('奇异时仍给出 GG 校正，重复测量的 Holm 只统计可检验的配对', async () => {
    const report = await repeatedAnalysis(
      data.map((r) => ({ ...r, b: r.a })),
      { value: ['a', 'b', 'c'] },
      signal,
    )
    expect(report).toContain('无法可靠检验球形性')
    expect(report).toContain('Greenhouse–Geisser (GG) | <i>.500')
    expect(report).not.toMatch(/NaN|Infinity/)
    expect(adjust([0.01, 0.02, NaN], 'holm', 'valid')).toEqual([0.02, 0.02, NaN])
    expect(adjust([0.01, 0.02, NaN], 'holm')).toEqual([0.03, 0.04, NaN])
  })

  it('取消后不交付半份报告', async () => {
    const controller = new AbortController()
    const first = shapiroReport(data, { variables: ['a', 'b'] }, controller.signal)
    const second = repeatedAnalysis(data, { value: ['a', 'b', 'c'] }, controller.signal)
    controller.abort()
    await expect(first).rejects.toBe(controller.signal.reason)
    await expect(second).rejects.toBe(controller.signal.reason)
    expect(() => iccReport(data, { variables: ['a', 'b'] }, controller.signal)).toThrow(
      controller.signal.reason,
    )
  })
})
