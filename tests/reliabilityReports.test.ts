import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { closeR } from '../src/lib/calculates/r/runtime'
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

const { init, close, evaluate, install } = vi.hoisted(() => ({
  init: vi.fn<() => Promise<void>>(),
  install: vi.fn<() => Promise<void>>(),
  close: vi.fn(),
  evaluate:
    vi.fn<
      (
        script: string,
        output: string,
        opts: { env: { dataBytes: Uint8Array; factors: number; nRows: number; nCols: number } },
      ) => Promise<string[]>
    >(),
}))
vi.mock('webr', () => ({
  WebR: class {
    init = init
    close = close
    installPackages = install
    evalRBoolean = () => Promise.resolve(true)
    evalRString = () => Promise.resolve('R psych')
    evalRRaw = evaluate
    flush = () => Promise.resolve([])
  },
}))
afterEach(() => {
  closeR()
  vi.useRealTimers()
  vi.resetAllMocks()
})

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
    const corr = corrReliabilityReport(rows, { variables: ['x', 'y'] })
    const half = halfReliabilityReport(rows, halves)
    const homo = await homoReliabilityReport(rows, { variables }, signal)
    expect(corr).toContain('| - | 8 | <i>.915</i> | <i>.836</i> |')
    expect(half).toContain('| - | 8 | 2 | 2 | <i>.948</i> |')
    expect(homo).toContain('| - | 3 | 8 | <i>.942</i> |')
    expect(homo).not.toContain('omega')
    expect(init).not.toHaveBeenCalled()
  })

  it('分组按数值排序，同一分析仅使用完整配对，排除分组缺失记录', async () => {
    const data = [...rows, ...incomplete]
    const corr = corrReliabilityReport(data, { variables: ['x', 'y'], group: 'group' })
    const half = halfReliabilityReport(data, { ...halves, group: 'group' })
    const homo = await homoReliabilityReport(data, { variables, group: 'group' }, signal)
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
    await expect(homoReliabilityReport(rows, { variables, group: 'x' }, signal)).rejects.toThrow(
      '分组变量',
    )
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
    evaluate.mockResolvedValueOnce(['omega\t1\t0.91']).mockResolvedValueOnce(['omega\t1\t0.85'])
    const result = await homoReliabilityReport(
      [...rows, ...incomplete],
      { ...omega, manualNFactors: 1 },
      signal,
    )
    expect(install).toHaveBeenCalledTimes(1)
    expect(evaluate).toHaveBeenCalledTimes(2)
    const [script, , { env }] = evaluate.mock.calls[0]
    expect(script).toContain('psych::omega(items, nfactors = factors')
    expect(env).toMatchObject({ factors: 1, nRows: 4, nCols: 3 })
    expect(Array.from(new Float64Array(env.dataBytes.buffer))).toEqual([
      8, 11, 13, 16, 5, 14, 10, 17, 6, 17, 8, 12,
    ])
    expect(result).toContain('| 2 | 3 | 4 | <i>.835</i> | <i>.910</i> |')
    expect(result).toContain('| 10 | 3 | 4 | <i>.944</i> | <i>.850</i> |')
  })

  it('仅剩单组仍保留组名与样本量，文本标签不会写入 R 表达式或破坏表格', async () => {
    evaluate.mockResolvedValue(['omega\t1\t0.821'])
    const data = rows.map((row) => ({ ...row, group: '二班|\n甲' }))
    const report = await homoReliabilityReport(data, omega, signal)
    expect(report).toContain('| 二班\\| 甲 | 3 | 8 | <i>.942</i> | <i>.821</i> |')
    expect(evaluate.mock.calls[0][0]).not.toContain('二班')
    expect(evaluate.mock.calls[0][2].env.factors).toBe(0)
  })

  it.each([0, 1.5, 4, Number.NaN])('非法因子数 %s 不加载 R', async (manualNFactors) => {
    await expect(homoReliabilityReport(rows, { ...omega, manualNFactors }, signal)).rejects.toThrow(
      '因子数',
    )
    expect(init).not.toHaveBeenCalled()
  })

  it('拒绝无效系数，R 报错不把原始数据或运行代码带入工具消息', async () => {
    evaluate.mockResolvedValueOnce(['omega\t1\tNaN']).mockRejectedValueOnce(new Error('raw matrix'))
    await expect(homoReliabilityReport(rows, omega, signal)).rejects.toThrow('Omega 计算失败')
    await expect(homoReliabilityReport(rows, omega, signal)).rejects.toThrow(
      /^Omega 计算失败，请检查题目变异、样本量和因子数$/,
    )
  })

  it('初始化期间可立即取消，后续初始化完成也不会开始计算', async () => {
    const controller = new AbortController()
    const ready = Promise.withResolvers<void>()
    const started = Promise.withResolvers<void>()
    init.mockImplementation(() => {
      started.resolve()
      return ready.promise
    })
    const pending = homoReliabilityReport(rows, omega, controller.signal)
    await started.promise
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(close).toHaveBeenCalledTimes(1)
    ready.resolve()
    await Promise.resolve()
    expect(install).not.toHaveBeenCalled()
    expect(evaluate).not.toHaveBeenCalled()
  })

  it('并发只保留一份空闲实例，复用后重置 60 秒回收时间', async () => {
    vi.useFakeTimers()
    evaluate.mockResolvedValue(['omega\t1\t0.75'])
    const options = { ...omega, group: undefined }
    const run = () => homoReliabilityReport(rows, options, signal)
    await Promise.all([run(), run()])
    expect(close).toHaveBeenCalledTimes(1)
    expect(install).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(59000)
    await run()
    expect(install).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(59000)
    expect(close).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(close).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('离开页面时关闭运行中的实例，恢复后可以重新计算', async () => {
    const started = Promise.withResolvers<void>()
    evaluate.mockImplementationOnce(() => {
      started.resolve()
      return new Promise(() => {})
    })
    const pending = homoReliabilityReport(rows, omega, signal)
    await started.promise
    closeR()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(close).toHaveBeenCalledTimes(1)
    evaluate.mockResolvedValue(['omega\t1\t0.75'])
    expect(await homoReliabilityReport(rows, omega, signal)).toContain('.750')
    closeR()
    expect(close).toHaveBeenCalledTimes(2)
  })

  it('第一组求值时取消，不再调度下一组，也不使用迟到的系数', async () => {
    const controller = new AbortController()
    const started = Promise.withResolvers<void>()
    const finished = Promise.withResolvers<string[]>()
    evaluate.mockImplementation(() => {
      started.resolve()
      return finished.promise
    })
    const pending = homoReliabilityReport(rows, omega, controller.signal)
    await started.promise
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(close).toHaveBeenCalledTimes(1)
    finished.resolve(['omega\t1\t0.98'])
    await Promise.resolve()
    expect(evaluate).toHaveBeenCalledTimes(1)
  })
})
