import { describe, expect, it } from 'vite-plus/test'

import { rankReport } from '../src/lib/calculates/rankReports'
import { sheetText } from '../src/lib/publication/book'
import { rankData } from './fixtures/rankData'

const signal = new AbortController().signal
describe('秩检验与 R stats 对照', () => {
  it('独立秩和、配对符号秩处理并列组和零差记录', async () => {
    const { report: independent } = await rankReport(
      rankData,
      { value: 'x', group: 'g' },
      'mann',
      signal,
    )
    expect(independent).toContain('| A | B | 9 | .175')
    const { report: paired } = await rankReport(
      rankData,
      { variables: ['a', 'b'] },
      'wilcoxon',
      signal,
    )
    expect(paired).toContain('| a | b | 21 |')
    expect(paired).toContain('.031')
    expect(paired).toContain('| 6 | 6 | 精确 |')
    const { report: oneSide } = await rankReport(
      rankData,
      { variables: ['a', 'b'], alternative: 'greater' },
      'wilcoxon',
      signal,
    )
    expect(oneSide).toContain('.016')
    await expect(
      rankReport(
        rankData.map((r) => ({ ...r, b: r.a })),
        { variables: ['a', 'b'] },
        'wilcoxon',
        signal,
      ),
    ).rejects.toThrow('均为零')
  })
  it('多组秩检验按完整样本计算，Holm 校正后的 p 与 R 一致', async () => {
    const { report: k } = await rankReport(rankData, { value: 'x', group: 'g3' }, 'kruskal', signal)
    expect(k).toContain('<i>H</i>(2) = 0.51')
    const { report: f, tables } = await rankReport(
      [...rankData, { a: 0, b: 0 }],
      { variables: ['a', 'b', 'c'] },
      'friedman',
      signal,
    )
    expect(f).toContain('因缺失排除 1 条')
    expect(f).toContain('χ²(2) = 5.69')
    expect(f).toContain('| .031 | .094')
    expect(sheetText(tables[0], true)).toContain('a\t12\t2.5\t1\t4\t' + 29 / 12)
    expect(sheetText(tables[1], true)).toContain('a\tb\t21\t0.03125\t0.09375\t1\t6\t6')
  })
})

describe('总体检验与多重校正', () => {
  const data = Array.from({ length: 6 }, (_, i) => ({ a: i, b: i, c: i + 1 }))
  const variables = ['a', 'b', 'c']
  it('Friedman 报告 Kendall’s W，不能检验的配对计入预设比较数', async () => {
    for (const correction of ['holm', 'bonferroni', 'BH'] as const) {
      const { report } = await rankReport(data, { variables, correction }, 'friedman', signal)
      expect(report).toContain('对全部 3 对')
      expect(report).toContain('仍计入校正')
      expect(report).toContain('Kendall’s <i>W</i> = 1.00')
      expect(report).toContain('| a | b | — | — | — | — | 6 | 0 | — |')
      expect(report).toContain(correction === 'BH' ? '| .047 |' : '| .094 |')
      expect(report).not.toMatch(/webR|NaN|Infinity/)
    }
  })
  it('Kruskal–Wallis 按数值排序，常数组合留空', async () => {
    const rows = [10, 2, 3].flatMap((g) =>
      Array.from({ length: 3 }, () => ({ x: g === 10 ? 2 : 1, g })),
    )
    const { report } = await rankReport(
      [...rows, { g: 3 }, { x: 0 }],
      { value: 'x', group: 'g' },
      'kruskal',
      signal,
    )
    expect(report).toContain('因缺失排除 2 条')
    expect(report).toContain('秩 ε² = 1.00')
    expect(report).toContain('| 2 | 3 | — | — | — | — | 6 | — |')
    expect(report).toContain('| 3 | 10 | 0')
  })
  it('拒绝无变异、列重复、有效配对不足及过多比较', async () => {
    const same = data.map(({ a }) => ({ a, b: a, c: a }))
    await expect(rankReport(same, { variables }, 'friedman', signal)).rejects.toThrow('秩没有变异')
    await expect(
      rankReport(
        [
          { x: 2, g: 1 },
          { x: 2, g: 2 },
        ],
        { value: 'x', group: 'g' },
        'mann',
        signal,
      ),
    ).rejects.toThrow('所有数值相同')
    await expect(
      rankReport(data, { variables: ['a', 'b', 'a'] }, 'friedman', signal),
    ).rejects.toThrow('互不重复')
    await expect(rankReport(data.slice(0, 1), { variables }, 'friedman', signal)).rejects.toThrow(
      '两对',
    )
    await expect(
      rankReport(data, { variables: Array(142).fill('x') }, 'friedman', signal),
    ).rejects.toThrow('10000')
  })
  it('计算中取消后不返回未完成的比较表', async () => {
    const controller = new AbortController()
    const task = rankReport(data, { variables }, 'friedman', controller.signal)
    controller.abort()
    await expect(task).rejects.toBe(controller.signal.reason)
    await expect(rankReport(data, { variables }, 'friedman', controller.signal)).rejects.toBe(
      controller.signal.reason,
    )
  })
})
