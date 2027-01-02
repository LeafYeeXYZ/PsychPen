import { describe, expect, it } from 'vite-plus/test'

import { mcnemarReport, partialAnalysis } from '../src/lib/calculates/associations'
import { powerReport } from '../src/lib/calculates/power'
import { welchAnalysis } from '../src/lib/calculates/robustAnova'
import { rocReport } from '../src/lib/calculates/roc'

const signal = new AbortController().signal

it('ROC 完全区分时解释缺失的 DeLong 区间', () => {
  const rows = [0, 1, 2, 3].map((score) => ({ score, y: Number(score > 1) }))
  const { report, tables } = rocReport(rows, { score: 'score', y: 'y', direction: 'high' })
  expect(tables[0].rows[0]).toMatchObject([2, 2, { value: 1 }, { value: 0 }, '—'])
  expect(report).toContain('DeLong 标准误为零')
})

it('McNemar 报告排除不完整记录，并标明没有不一致对', () => {
  const rows = [{ a: '甲', b: '甲' }, { a: '乙', b: '乙' }, { a: '丙' }]
  const { report } = mcnemarReport(rows, { variables: ['a', 'b'] }, signal)
  expect(report).toContain('没有不一致对')
  expect(report).toContain('因缺失排除 1 条')
})

const observed = [
  [12, 14, 18, 21, 21, 40, 13, 4, 8, 19, 23],
  [2, 5, 7, 8, 9, 11, 3, 2, 5, 7, 9],
  [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6],
  [0, 4, 2, 5, 7, 2, 7, 3, 0, 9, 1],
  [4, 3, 8, 5, 8, 9, 2, 3, 6, 7, 8],
]
const rows = observed[0].map((x, i) => ({
  x,
  y: observed[1][i],
  z: observed[2][i],
  a: observed[3][i],
  b: observed[4][i],
}))
const options = { variables: ['x', 'y', 'z'], controls: ['a', 'b'] }

describe('偏相关报告与结果表', () => {
  it('多控制变量使用同一批完整样本，保留双侧概率、Fisher 区间和 Holm 校正原值', async () => {
    const { tables, report } = await partialAnalysis(
      [...rows, { x: 10, y: 8, z: 1, a: 7 }],
      options,
      signal,
    )
    expect(report).toContain('因缺失排除 1 条')
    expect(report).toContain('df = 7')
    const [matrix, pairs] = tables
    const expected = [
      [
        0.7288091484917834, 0.1253676244761597, 0.9386212825747496, 0.02591703954636059,
        0.07775111863908177,
      ],
      [
        -0.343911727116624, -0.8206073394334478, 0.4149943842713208, 0.36481997046217207,
        0.72963994092434414,
      ],
      [
        -0.1892468556451728, -0.758089626718923, 0.5431380407839052, 0.62579110260318116,
        0.72963994092434414,
      ],
    ]
    expect(matrix.n).toBe(11)
    expect(matrix.rows[0][2]).toEqual(matrix.rows[1][1])
    expected.forEach(([r, low, high, p, q], i) => {
      expect(pairs.rows[i].slice(2)).toMatchObject([
        { value: expect.closeTo(r, 12) },
        { lower: expect.closeTo(low, 12), upper: expect.closeTo(high, 12) },
        { value: expect.closeTo(r * Math.sqrt(7 / (1 - r * r)), 12) },
        { value: expect.closeTo(p, 12) },
        { value: expect.closeTo(q, 12) },
        11,
      ])
    })
  })
  it('列平移、改变控制变量顺序不改变相关，df = 1 时只隐藏区间', async () => {
    const shifted = rows.map((r) => ({ ...r, x: r.x + 1e12, a: r.a * 1e-7, b: r.b * 1e5 }))
    const fit = await partialAnalysis(
      shifted,
      { ...options, controls: ['b', 'a'], correction: 'BH' },
      signal,
    )
    expect(fit.tables[1].rows[1][6]).toMatchObject({
      value: expect.closeTo(0.54722995569325805, 12),
    })
    const small = await partialAnalysis(
      rows.slice(0, 5),
      { ...options, correction: 'none' },
      signal,
    )
    expect(small.report).toContain('df = 1')
    const unadjusted = [0.3767355681643927, 0.7509356742033044, 0.8723287576323027]
    for (const [i, pair] of small.tables[1].rows.entries()) {
      expect(pair[3]).toBe('—')
      expect(pair[5]).toMatchObject({
        kind: 'probability',
        value: expect.closeTo(unadjusted[i], 12),
      })
      expect(pair[6]).toBe(5)
    }
  })
  it('共线、无变异和控制后无残差时拒绝计算', async () => {
    for (const invalid of [
      rows.map((r) => ({ ...r, b: r.a * 2 })),
      rows.map((r) => ({ ...r, b: 1 })),
      rows.map((r) => ({ ...r, x: 3 * r.a - 2 * r.b + 7 })),
    ]) {
      await expect(partialAnalysis(invalid, options, signal)).rejects.toThrow('共线')
    }
  })
})

const samples = [
  [1, 3, 2, 5, 4],
  [2, 8, 3, 11],
  [6, 6.5, 7, 7.5, 8, 8.5],
]
describe('Welch 与 Games–Howell', () => {
  it('按数值组序相减，丢弃缺失组和非有限观测', async () => {
    const data = samples.flatMap((values, i) => values.map((y) => ({ y, g: [2, 10, 11][i] })))
    const opts = { value: 'y', group: 'g' }
    const { report } = await welchAnalysis(
      [{ y: 1 }, { y: NaN, g: 20 }, ...data.toReversed()],
      opts,
      signal,
    )
    expect(report).toContain('| 2 | 10 | -3.00 |')
    expect(report).toContain('因缺失排除 2 条')
  })
})

describe('Pearson 检验力报告', () => {
  const opts = { kind: 'correlation' as const, alpha: 0.05, effect: 0.3, target: 0.8 }
  it('单尾和双尾取满足目标的最小样本，招募人数向上取整', async () => {
    const v = { ...opts, mode: 'size' as const, loss: 10 }
    const report = await powerReport([], v, signal)
    expect(report).toContain('| \\|ρ\\| | 有效 <i>N</i> | 设计检验力 |')
    expect(report).toContain('| .300 | 85 | .804 |')
    expect(report).toContain('95 人')
    expect(await powerReport([], { ...v, alternative: 'one' }, signal)).toContain(
      '| .300 | 67 | .802 |',
    )
    expect(await powerReport([], { ...opts, mode: 'power', number: 84 }, signal)).toContain('.7996')
  })
  it('灵敏度、最小有效样本与人数上限', async () => {
    const v = { ...opts, mode: 'sensitivity' as const, number: 34 }
    expect(await powerReport([], v, signal)).toContain('.460')
    expect(await powerReport([], { ...v, alternative: 'one' }, signal)).toContain('.414')
    expect(await powerReport([], { ...v, number: 4 }, signal)).toContain('.987')
    await expect(powerReport([], { ...v, number: 3 }, signal)).rejects.toThrow('4 对')
    await expect(powerReport([], { ...opts, mode: 'size', effect: 1e-6 }, signal)).rejects.toThrow(
      '100 万',
    )
  })
})
it('原生计算尊重取消信号，不回填中途停止的报告', async () => {
  const controller = new AbortController()
  const inFlight = partialAnalysis(rows, options, controller.signal)
  controller.abort()
  await expect(inFlight).rejects.toMatchObject({ name: 'AbortError' })
  await expect(
    welchAnalysis(rows, { value: 'x', group: 'z' }, controller.signal),
  ).rejects.toMatchObject({ name: 'AbortError' })
  await expect(
    powerReport(
      [],
      { kind: 'correlation', mode: 'power', alpha: 0.05, effect: 0.3, number: 84 },
      controller.signal,
    ),
  ).rejects.toMatchObject({ name: 'AbortError' })
  expect(() => mcnemarReport(rows, { variables: ['a', 'b'] }, controller.signal)).toThrow('abort')
})
