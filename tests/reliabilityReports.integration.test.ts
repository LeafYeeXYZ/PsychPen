import { describe, expect, it, vi } from 'vite-plus/test'

import {
  corrReliabilityReport,
  halfReliabilityReport,
  homoReliabilityReport,
} from '../src/lib/calculates/reliabilityReports'
import { runOmega } from '../src/lib/calculates/runFactors'
import { sheetText } from '../src/lib/publication/book'
import type { DataRow } from '../src/types'

vi.mock(import('../src/lib/calculates/runFactors'), async () => {
  const actual = await import('./fixtures/factors')
  return { ...actual, runOmega: vi.fn(actual.runOmega) }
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
    expect(corr.report).toContain('| 全部 | 8 | .91 | .84 | [.59, .98] |')
    expect(half.report).toContain('| 全部 | 8 | 2 | 2 | .95 |')
    expect(homo.report).toContain('| 全部 | 3 | 8 | .94 |')
    expect(homo.report).not.toContain('omega')
    const raw = sheetText(corr.tables[0], true).split('\n')[1].split('\t').map(Number)
    expect(raw[2]).toBeCloseTo(0.915, 3)
    expect(raw[4]).toBeCloseTo(0.59, 2)
    expect(raw[5]).toBeCloseTo(0.98, 2)
    expect(raw[3]).toBeCloseTo(raw[2] ** 2, 14)
    expect(runOmega).not.toHaveBeenCalled()
  })

  it('分组按数值排序，同一分析仅使用完整配对，排除分组缺失记录', async () => {
    const data = [...rows, ...incomplete]
    const corr = corrReliabilityReport(data, { variables: ['x', 'y'], group: 'group' })
    const half = halfReliabilityReport(data, { ...halves, group: 'group' })
    const homo = await homoReliabilityReport(data, { variables, group: 'group' }, signal)
    expect(corr.report).toContain('因缺失排除 3 条')
    expect(corr.report).toContain(
      '| 2 | 4 | .84 | .70 | [-.63, .997] |\n| 10 | 4 | .94 | .89 | [-.18, .999] |',
    )
    expect(half.report).toContain('| 2 | 4 | 2 | 2 | .89 |\n| 10 | 4 | 2 | 2 | .92 |')
    expect(homo.report).toContain('| 2 | 3 | 4 | .83 |\n| 10 | 3 | 4 | .94 |')
  })

  it('样本不足或完全相关时保留相关系数并说明缺失区间', () => {
    for (const data of [rows.slice(0, 3), [1, 2, 3, 4].map((x) => ({ x, y: x }))]) {
      const { report, tables } = corrReliabilityReport(data, { variables: ['x', 'y'] })
      expect(report).toContain('不足 4 对或完全相关')
      expect(tables[0].rows[0][2]).toHaveProperty('value')
      expect(tables[0].rows[0].at(-1)).toBe('—')
    }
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
})

describe('按需运行 Omega', () => {
  it('传入的样本与 α 对齐，分组一次提交，按列传输', async () => {
    const result = await homoReliabilityReport(
      [...rows, ...incomplete],
      { ...omega, manualNFactors: 1 },
      signal,
    )
    const [groups, k] = vi.mocked(runOmega).mock.calls[0]
    expect(k).toBe(1)
    expect(groups).toHaveLength(2)
    expect(groups[0].flatMap((c) => [...c])).toEqual([8, 11, 13, 16, 5, 14, 10, 17, 6, 17, 8, 12])
    expect(result.report).toContain('| 2 | 3 | 4 | .83 | .86 |')
    expect(result.report).toContain('| 10 | 3 | 4 | .94 | .95 |')
  })
  it('两题保留 α，省略不可识别的 ω', async () => {
    const data = [1, 3, 4, 2, 5, 6].map((y, i) => ({ x: i + 1, y }))
    const { report, tables } = await homoReliabilityReport(
      data,
      { variables: ['x', 'y'], calculateOmega: true },
      signal,
    )
    expect(report).toContain('| 全部 | 2 | 6 | .91 |\n')
    expect(report).toContain('总 ω 至少需要 3 道题')
    expect(report).not.toContain('| ω |')
    expect(tables[0].headers).toHaveLength(4)
    expect(report).not.toContain('References')
  })
  it('单组保留组名，转义表格符号，因子过多时仅报告 α', async () => {
    const data = rows.map((row) => ({ ...row, group: '二班|\n甲' }))
    const { report, tables } = await homoReliabilityReport(
      data,
      { ...omega, manualNFactors: 2 },
      signal,
    )
    expect(report).toContain('| 二班\\| 甲 | 3 | 8 | .94 |\n')
    expect(report).toContain('自由度为负')
    expect(sheetText(tables[0], true)).toContain('二班| 甲\t3\t8\t')
    expect(report).not.toContain('| ω |')
    expect(tables[0].headers).toHaveLength(4)
    expect(report).not.toContain('最小残差')
  })
  it.each([0, 1.5, 3, 4, NaN])('拒绝无效因子数 %s', async (manualNFactors) => {
    await expect(homoReliabilityReport(rows, { ...omega, manualNFactors }, signal)).rejects.toThrow(
      '因子数',
    )
  })
  it('拒绝退化矩阵和已取消的任务', async () => {
    await expect(
      homoReliabilityReport(
        rows.map((row) => ({ ...row, z: row.x })),
        omega,
        signal,
      ),
    ).rejects.toThrow('非正定')
    await expect(homoReliabilityReport(rows, omega, AbortSignal.abort())).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
})
