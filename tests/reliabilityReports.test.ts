import { describe, expect, it, vi } from 'vite-plus/test'

import {
  corrReliabilityReport,
  halfReliabilityReport,
  homoReliabilityReport,
} from '../src/lib/calculates/reliabilityReports'
import {
  AlphaRealiability,
  CorrRealiability,
  HalfRealiability,
} from '../src/lib/statistics/reliability'
import type { DataRow } from '../src/types'

const rows: DataRow[] = [
  { group: 10, x: 1, y: 2, z: 3, w: 5 },
  { group: 10, x: 3, y: 2, z: 1, w: 1 },
  { group: 10, x: 4, y: 5, z: 7, w: 2 },
  { group: 10, x: 7, y: 9, z: 8, w: 9 },
  { group: 2, x: 8, y: 5, z: 6, w: 7 },
  { group: 2, x: 11, y: 14, z: 17, w: 5 },
  { group: 2, x: 13, y: 10, z: 8, w: 8 },
  { group: 2, x: 16, y: 17, z: 12, w: 13 },
]
const incomplete: DataRow[] = [
  { group: 10, x: 8, z: 2, w: 3 },
  { group: 2, y: 8, z: 1, w: 2 },
  { x: 23, y: 30, z: 2, w: 3 },
]
const variables = ['x', 'y', 'z']
const halves = { variablesA: ['x', 'z'], variablesB: ['y', 'w'] }
const omega = { variables, group: 'group', calculateOmega: true }
const signal = new AbortController().signal

describe('手动与助手共用的信度报告', () => {
  it('总样本相关、分半修正和 α 与 R 参考值一致，α 不加载 R 模块', async () => {
    const getR = vi.fn<() => Promise<never>>()
    const corr = corrReliabilityReport(rows, { variables: ['x', 'y'] })
    const half = halfReliabilityReport(rows, halves)
    const homo = await homoReliabilityReport(rows, { variables }, signal, getR)
    expect(corr).toContain('| - | 8 | <i>.915</i> | <i>.836</i> |')
    expect(half).toContain('| - | 8 | 2 | 2 | <i>.948</i> |')
    expect(homo).toContain('| - | 3 | 8 | <i>.942</i> |')
    expect(homo).not.toContain('omega')
    expect(getR).not.toHaveBeenCalled()
  })

  it('分组按数值排序，同一分析仅使用完整配对，排除分组缺失记录', async () => {
    const data = [...rows, ...incomplete]
    const corr = corrReliabilityReport(data, { variables: ['x', 'y'], group: 'group' })
    const half = halfReliabilityReport(data, { ...halves, group: 'group' })
    const homo = await homoReliabilityReport(data, { variables, group: 'group' }, signal, vi.fn())
    expect(corr).toContain(
      '| 2 | 4 | <i>.838</i> | <i>.703</i> |\n| 10 | 4 | <i>.945</i> | <i>.893</i> |',
    )
    expect(half).toContain('| 2 | 4 | 2 | 2 | <i>.889</i> |\n| 10 | 4 | 2 | 2 | <i>.919</i> |')
    expect(homo).toContain('| 2 | 3 | 4 | <i>.835</i> |\n| 10 | 3 | 4 | <i>.944</i> |')
  })

  it('拒绝空数据、单条有效记录、重复题目、混用分组变量和不等长的两半', async () => {
    expect(() =>
      corrReliabilityReport(incomplete, { variables: ['x', 'y'], group: 'group' }),
    ).toThrow('完整')
    expect(() =>
      corrReliabilityReport(rows.slice(0, 5), { variables: ['x', 'y'], group: 'group' }),
    ).toThrow('两条')
    expect(() => corrReliabilityReport(rows, { variables: ['x', 'x'] })).toThrow('重复')
    expect(() => halfReliabilityReport(rows, { ...halves, variablesB: ['y', 'x'] })).toThrow('重复')
    expect(() => halfReliabilityReport(rows, { ...halves, variablesB: ['y'] })).toThrow('相等')
    await expect(
      homoReliabilityReport(rows, { variables, group: 'x' }, signal, vi.fn()),
    ).rejects.toThrow('分组变量')
  })

  it('数值退化时避免返回空结果、NaN 和无穷大', () => {
    expect(() => new CorrRealiability([1, 2], [2, 1], [1, 2])).toThrow('两对')
    expect(() => new CorrRealiability([1, 2, 3], [0.1, 0.1, 0.1])).toThrow('变异')
    expect(() => new HalfRealiability([1, 2], [3, 2])).toThrow('负相关')
    expect(
      () =>
        new AlphaRealiability([
          [1, 2],
          [2, 1],
        ]),
    ).toThrow('总分')
    expect(() => new AlphaRealiability([[], []], [])).toThrow('两个')
  })
})

describe('按需运行 Omega', () => {
  it('传入的样本与 α 一一对应，每组一份以被试为行的题项矩阵', async () => {
    const evalRNumber = vi
      .fn<(code: string) => Promise<number>>()
      .mockResolvedValueOnce(0.91)
      .mockResolvedValueOnce(0.85)
    const getR = vi.fn(() => Promise.resolve({ evalRNumber }))
    const result = await homoReliabilityReport(
      [...rows, ...incomplete],
      { ...omega, manualNFactors: 1 },
      signal,
      getR,
    )
    expect(getR).toHaveBeenCalledTimes(1)
    expect(evalRNumber).toHaveBeenCalledTimes(2)
    expect(evalRNumber.mock.calls[0][0]).toBe(
      'psych::omega(t(matrix(c(8, 11, 13, 16, 5, 14, 10, 17, 6, 17, 8, 12), nrow = 3, byrow = TRUE)), nfactors = 1, plot = FALSE)$omega.tot',
    )
    expect(result).toContain('| 2 | 3 | 4 | <i>.835</i> | <i>.910</i> |')
    expect(result).toContain('| 10 | 3 | 4 | <i>.944</i> | <i>.850</i> |')
  })

  it('仅剩单组仍保留组名与样本量，文本标签不会写入 R 表达式或破坏表格', async () => {
    const evalRNumber = vi.fn<(code: string) => Promise<number>>().mockResolvedValue(0.821)
    const data = rows.map((row) => ({ ...row, group: '二班|\n甲' }))
    const report = await homoReliabilityReport(data, omega, signal, () =>
      Promise.resolve({ evalRNumber }),
    )
    expect(report).toContain('| 二班\\| 甲 | 3 | 8 | <i>.942</i> | <i>.821</i> |')
    expect(evalRNumber.mock.calls[0][0]).not.toMatch(/二班|nfactors/)
  })

  it.each([0, 1.5, 4, Number.NaN])('非法因子数 %s 不加载 R', async (manualNFactors) => {
    const getR = vi.fn<() => Promise<never>>()
    await expect(
      homoReliabilityReport(rows, { ...omega, manualNFactors }, signal, getR),
    ).rejects.toThrow('因子数')
    expect(getR).not.toHaveBeenCalled()
  })

  it('拒绝无效系数，R 报错不把原始数据或运行代码带入工具消息', async () => {
    const evalRNumber = vi
      .fn<() => Promise<number>>()
      .mockResolvedValueOnce(Number.NaN)
      .mockRejectedValueOnce(new Error('raw matrix'))
    const getR = () => Promise.resolve({ evalRNumber })
    await expect(homoReliabilityReport(rows, omega, signal, getR)).rejects.toThrow('Omega 计算失败')
    await expect(homoReliabilityReport(rows, omega, signal, getR)).rejects.toThrow(
      /^Omega 计算失败，请检查题目变异、样本量和因子数$/,
    )
  })

  it('初始化期间可立即取消，后续初始化完成也不会开始计算', async () => {
    const controller = new AbortController()
    const evalRNumber = vi.fn<() => Promise<number>>()
    const ready = Promise.withResolvers<{ evalRNumber: typeof evalRNumber }>()
    const pending = homoReliabilityReport(rows, omega, controller.signal, () => ready.promise)
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    ready.resolve({ evalRNumber })
    await Promise.resolve()
    expect(evalRNumber).not.toHaveBeenCalled()
  })

  it('第一组求值时取消，不再调度下一组，也不使用迟到的系数', async () => {
    const controller = new AbortController()
    const started = Promise.withResolvers<void>()
    const finished = Promise.withResolvers<number>()
    const evalRNumber = vi.fn(() => {
      started.resolve()
      return finished.promise
    })
    const pending = homoReliabilityReport(rows, omega, controller.signal, () =>
      Promise.resolve({ evalRNumber }),
    )
    await started.promise
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    finished.resolve(0.98)
    await Promise.resolve()
    expect(evalRNumber).toHaveBeenCalledTimes(1)
  })
})
