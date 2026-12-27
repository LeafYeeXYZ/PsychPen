import { describe, expect, it, vi } from 'vite-plus/test'

import { rankReport } from '../src/lib/calculates/rankReports'
import { rankComparison, rankSummary } from '../src/lib/statistics/nonparam/rankTests'
import { rankData } from './fixtures/rankData'

vi.mock('webr', () => {
  throw new Error('秩检验不应加载 webR')
})
const signal = new AbortController().signal
describe('秩检验与 R stats 对照', () => {
  it('独立秩和、配对符号秩处理并列组和零差记录', async () => {
    const independent = await rankReport(rankData, { value: 'x', group: 'g' }, 'mann', signal)
    expect(independent).toContain('| A | B | <i>9.000</i> | <i>.175</i>')
    const paired = await rankReport(rankData, { variables: ['a', 'b'] }, 'wilcoxon', signal)
    expect(paired).toContain('21.000')
    expect(paired).toContain('.031*')
    expect(paired).toContain('| 6 | 6 | 精确 |')
    const oneSide = await rankReport(
      rankData,
      { variables: ['a', 'b'], alternative: 'greater' },
      'wilcoxon',
      signal,
    )
    expect(oneSide).toContain('.016*')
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
    const k = await rankReport(rankData, { value: 'x', group: 'g3' }, 'kruskal', signal)
    expect(k).toContain('H(2) = <i>.507</i>')
    const f = await rankReport(
      [...rankData, { a: 0, b: 0 }],
      { variables: ['a', 'b', 'c'] },
      'friedman',
      signal,
    )
    expect(f).toContain('因缺失排除 1 条')
    expect(f).toContain('5.688')
    expect(f).toContain('| <i>.031*</i> | <i>.094</i>')
  })
})

describe('精确概率及连续性校正', () => {
  it('并列时直接穷举七人的全部分组和全部符号，核对精确分布的两端', () => {
    const scores = [1, 1, 3, 4, 4, 4, 8]
    const mid = [1.5, 1.5, 3, 5, 5, 5, 7]
    const masks = Array.from({ length: 2 ** scores.length }, (_, i) => i)
    for (const paired of [false, true]) {
      const less = rankComparison(paired, 'less')
      const greater = rankComparison(paired, 'greater')
      const cases = masks.map((mask) => {
        const belongs = (i: number) => Boolean(mask & (1 << i))
        const a = paired
          ? scores.map((v, i) => (belongs(i) ? v : -v))
          : scores.filter((_, i) => belongs(i))
        const b = paired ? scores.map(() => 0) : scores.filter((_, i) => !belongs(i))
        const sum = mid.reduce((s, v, i) => (belongs(i) ? s + v : s), 0)
        return { a, b, sum }
      })
      for (const { a, b, sum } of cases) {
        if (!a.length || !b.length) continue
        const family = cases.filter((c) => c.a.length === a.length)
        expect(less(a, b).p).toBe(family.filter((c) => c.sum <= sum).length / family.length)
        expect(greater(a, b).p).toBe(family.filter((c) => c.sum >= sum).length / family.length)
      }
    }
  })

  it('两组不等长时取较小组构造分布，单尾仍以第一组为准', () => {
    const x = [1, 1, 1, 1],
      y = [1, 2]
    expect(rankComparison(false, 'less')(x, y)).toMatchObject({
      statistic: 2,
      p: 1 / 3,
      tied: 5,
      effect: -0.5,
      exact: true,
    })
    expect(rankComparison(false, 'greater')(y, x).p).toBe(1 / 3)
    expect(rankComparison(false)(x, y).p).toBe(2 / 3)
    expect(rankComparison(false)([1, 1, 2], [1, 2])).toMatchObject({ statistic: 2.5, p: 1 })
  })

  it('49 × 49 完全分离时保留非零尾概率，交换组别翻转效应量', () => {
    const x = Array.from({ length: 49 }, (_, i) => i),
      y = x.map((i) => i + 50)
    const compare = rankComparison(false)
    const first = compare(x, y),
      second = compare(y, x)
    expect(first.p / 7.850029192963307e-29).toBeCloseTo(1, 12)
    expect(second.p).toBe(first.p)
    expect([first.effect, second.effect]).toEqual([-1, 1])
    expect(first.exact).toBe(true)
  })

  it('精确分布按每组人数或去零后的配对数选择，50 起按备择方向校正半个单位', () => {
    const x = Array.from({ length: 50 }, (_, i) => ((i + 1) % 5) + 1)
    const y = Array.from({ length: 49 }, (_, i) => (i + 1) % 7)
    expect(rankComparison(false)(x.slice(0, 49), y).p).toBeCloseTo(0.9198744104440815, 12)
    const higher = rankComparison(false, 'greater')(x, y)
    expect(higher.exact).toBe(false)
    expect(higher.p).toBeCloseTo(0.5014144592579468, 12)
    const zero = x.map(() => 0)
    const signed = rankComparison(true, 'greater')
    expect(signed([0, ...x.slice(1)], zero)).toMatchObject({ zero: 1, p: 2 ** -49, exact: true })
    expect(signed(x, zero).p / 3.227505960091234e-10).toBeCloseTo(1, 10)
    expect(signed(x, zero).exact).toBe(false)
  })

  it('配对差先保留 12 位有效数字，包含小数抵消与半单位取偶', () => {
    const signed = rankComparison(true)
    expect(signed([0.3, 0.2, 0.1, 0.1, 0.2], [0.2, 0.1, 0.2, 0.3, 0.2])).toMatchObject({
      statistic: 4,
      p: 1,
      zero: 1,
      tied: 3,
    })
    expect(signed([123456789012.5, 123456789012, -123456789013], [0, 0, 0])).toMatchObject({
      statistic: 3,
      tied: 2,
    })
    expect(signed([1, -1, 0], [1, -1, 0])).toMatchObject({ p: NaN, zero: 3, tied: 0 })
  })
})

describe('总体检验与多重校正', () => {
  const data = Array.from({ length: 6 }, (_, i) => ({ a: i, b: i, c: i + 1 }))
  const variables = ['a', 'b', 'c']
  it('Friedman 计算被试内秩均值与 Kendall’s W，不能检验的配对计入预设比较数', async () => {
    expect(
      rankSummary(
        [
          [1, 2],
          [1, 2],
          [2, 3],
        ],
        true,
      ),
    ).toMatchObject({ meanRanks: [1.5, 1.5, 3], statistic: 4 })
    for (const correction of ['holm', 'bonferroni', 'BH'] as const) {
      const report = await rankReport(data, { variables, correction }, 'friedman', signal)
      expect(report).toContain('Kendall’s W = <i>1.000</i>')
      expect(report).toContain('| a | b | — | — | — | — | 6 | 0 | — |')
      expect(report).toContain(correction === 'BH' ? '| <i>.047*</i> |' : '| <i>.094</i> |')
      expect(report).not.toMatch(/webR|NaN|Infinity/)
    }
  })
  it('独立组按数值排序，常数组合留空，Kruskal–Wallis 的秩均值包含所有组', async () => {
    const rows = [10, 2, 3].flatMap((g) =>
      Array.from({ length: 3 }, () => ({ x: g === 10 ? 2 : 1, g })),
    )
    const report = await rankReport(
      [...rows, { g: 3 }, { x: 0 }],
      { value: 'x', group: 'g' },
      'kruskal',
      signal,
    )
    expect(report).toContain('因缺失排除 2 条')
    expect(report).toContain('秩 ε² = <i>1.000</i>')
    expect(report).toContain('| 2 | 3 | — | — | — | — | 6 | — |')
    expect(report).toContain('| 3 | 10 | <i>.000</i>')
    expect(
      rankSummary(
        [
          [1, 1, 1],
          [1, 1, 1],
          [2, 2, 2],
        ],
        false,
      ).meanRanks,
    ).toEqual([3.5, 3.5, 8])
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
    ).rejects.toThrow('不能重复')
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
