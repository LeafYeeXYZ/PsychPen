import { describe, expect, it } from 'vite-plus/test'

import { shapiroReport } from '../src/lib/calculates/associations'
import { iccReport } from '../src/lib/calculates/measurement'
import { repeatedAnalysis } from '../src/lib/calculates/robustAnova'

const signal = new AbortController().signal

describe('Shapiro–Wilk', () => {
  it('分组按数值排序，缺失逐列或逐组排除', async () => {
    const data = [1, 2, 3, 4, 5, 6].map((x, i) => ({
      x,
      y: i ? 3 * i : undefined,
      g: i < 3 ? 10 : 2,
    }))
    const { report: groups } = await shapiroReport(
      [...data, { y: 7, g: 2 }],
      { variables: ['x'], group: 'g' },
      signal,
    )
    expect(groups).toMatch(/\| 2 \| 3 \|[\s\S]*\| 10 \| 3 \|/)
    const { report: columns } = await shapiroReport(data, { variables: ['x', 'y'] }, signal)
    expect(columns).toMatch(/\| x \| 6 \|[\s\S]*\| y \| 5 \|/)
  })
})

describe('评分与重复测量', () => {
  const a = [3, 1, 2, 4, 6],
    b = [1, 1, 3, 3, 5],
    c = [4, 5, 2, 1, 3]
  const data = a.map((value, i) => ({ a: value, b: b[i], c: c[i] }))
  it('ICC 报告列出因评分缺失排除的记录数', () => {
    const { report } = iccReport([...data, { a: 3, b: 1 }], { variables: ['a', 'b', 'c'] }, signal)
    expect(report).toContain('因缺失排除 1 条')
    expect(report).not.toContain('webR')
  })

  it('奇异时仍给出 GG 校正', async () => {
    const { report } = await repeatedAnalysis(
      data.map((r) => ({ ...r, b: r.a })),
      { value: ['a', 'b', 'c'] },
      signal,
    )
    expect(report).toContain('无法可靠检验球形性')
    expect(report).toContain('Greenhouse–Geisser (GG) | <i>.500')
    expect(report).not.toMatch(/NaN|Infinity/)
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
