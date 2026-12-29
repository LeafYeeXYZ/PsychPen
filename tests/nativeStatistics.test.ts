import { describe, expect, it } from 'vite-plus/test'

import { welchAnova } from '../packages/psychpen/src/core/anova/welch'
import { studentizedRange } from '../packages/psychpen/src/core/distribution/range'
import { p2t, t2p } from '../packages/psychpen/src/core/distribution/t'
import { mcnemar } from '../packages/psychpen/src/core/nonparam/mcnemar'
import { adjust } from '../src/lib/calculates/adjust'
import { mcnemarReport, partialAnalysis } from '../src/lib/calculates/associations'
import { powerReport } from '../src/lib/calculates/power'
import { welchAnalysis } from '../src/lib/calculates/robustAnova'

const signal = new AbortController().signal

describe('McNemar · R mcnemar.test 与 binom.test', () => {
  it.each([
    [7, 13, 0.2635524772829728, 0.2631759643554688],
    [0, 30, 1.192436685441681e-7, 1.862645149230956e-9],
    [700, 1000, 4.112227537622345e-13, 3.585261571938541e-13],
    [3900, 4239, 0.0001792854809503487, 0.0001789283441420463],
  ])('%i 与 %i 对交换方向时结果不变', (b, c, p, exact) => {
    const test = mcnemar(b, c)
    expect(test).toEqual(mcnemar(c, b))
    expect(Number(test?.p) / p).toBeCloseTo(1, 10)
    expect(Number(test?.exact) / exact).toBeCloseTo(1, 9)
  })
  it('对称、相差一对、零不一致对和整行缺失', () => {
    expect(mcnemar(0, 0)).toBeNull()
    for (const n of [2, 3]) expect(mcnemar(2, n)).toEqual({ chi: 0, p: 1, exact: 1 })
    const rows = [{ a: '甲', b: '甲' }, { a: '乙', b: '乙' }, { a: '丙' }]
    const report = mcnemarReport(rows, { variables: ['a', 'b'] }, signal)
    expect(report).toContain('没有不一致对')
    expect(report).toContain('因缺失排除 1 条')
  })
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

describe('偏相关 · R cor(resid(lm(cbind(x,y,z) ~ a+b)))', () => {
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
        { value: expect.closeTo(p, 12) },
        { value: expect.closeTo(q, 12) },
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
    expect(fit.tables[1].rows[1][5]).toMatchObject({
      value: expect.closeTo(0.54722995569325805, 12),
    })
    const small = await partialAnalysis(
      rows.slice(0, 5),
      { ...options, correction: 'none' },
      signal,
    )
    expect(small.report).toContain('df = 1')
    for (const pair of small.tables[1].rows) {
      expect(pair[3]).toBe('—')
      expect(pair[4]).toEqual(pair[5])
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
  it('不可检验项占用比较名额，缺失值不参与 Holm 或 BH 排序', () => {
    const ps = [0.01, NaN, 0.03, 0.04]
    expect(adjust(ps, 'holm')).toEqual([0.04, NaN, 0.09, 0.09])
    expect(adjust(ps, 'BH')).toEqual([0.04, NaN, 0.16 / 3, 0.16 / 3])
    expect(adjust(ps, 'bonferroni')).toEqual([0.04, NaN, 0.12, 0.16])
  })
})

const samples = [
  [1, 3, 2, 5, 4],
  [2, 8, 3, 11],
  [6, 6.5, 7, 7.5, 8, 8.5],
]
describe('Welch 与 Games–Howell', () => {
  // tests/benchmarks/precision/studentized_range.py, checked at 100 and 150 decimal digits.
  it.each([
    [2, 2, 3, 6.084869844593311, 0.1679497056621563],
    [3, 2.001, 3, 8.32630624859837, 0.28827343285947954],
    [3, 3.669724770642202, 1.8973665961010275, 5.256801747014537, 0.4534408356319138],
    [3, 6.248374512353707, 7.479002866089018, 4.289637977766049, 0.003955452382198839],
    [3, 3.195581488002672, 0.8201498277207122, 5.679104980382759, 0.839238214876337],
    [3, 100, 3, 3.3645721239283386, 0.09064781995551234],
    [3, 25000, 3, 3.3146909876250588, 0.08556304079166371],
    [3, 25001, 3, 3.3146909797116906, 0.08556303997293818],
    [3, 1000000, 40, 3.3144981009628514, 1.900229254043342e-175],
    [4, 4, 3, 5.75706038339976, 0.2863562541991936],
    [4, 30, 30, 3.8454013530425115, 7.68948865990869e-19],
    [5, 3, 2, 7.501672090361233, 0.660526303612853],
    [7, 15, 4, 4.781613924270298, 0.13300707307139553],
    [6, 20, 3, 4.445236663675894, 0.3162952639688641],
    [10, 100, 5, 4.57678452657321, 0.020862781674879514],
    [20, 200, 5, 5.080122368053511, 0.05943242795170633],
    [100, 2, 2, 22.287460437937668, 0.995933599562359],
    [100, 2, 3, 22.287460437937668, 0.928035633231428],
    [100, 3.25, 8, 13.922097938571504, 0.22983765869256348],
    [141, 2.001, 3, 23.32115236895292, 0.9449522773092829],
    [141, 90, 6, 6.567601521776718, 0.1590897055018307],
  ])('学生化极差 %i 组，df = %f，q = %f', (k, df, q, critical, p) => {
    const range = studentizedRange(k, df)
    expect(Math.abs(range.p(q) / p - 1)).toBeLessThanOrEqual(1e-12)
    expect(Math.abs(range.critical95() / critical - 1)).toBeLessThanOrEqual(1e-12)
    expect(Math.abs(range.p(range.critical95()) - 0.05)).toBeLessThanOrEqual(1e-12)
  })
  it('大样本保留有限自由度校正', () => {
    const range = studentizedRange(141, 25001)
    expect(Math.abs(range.p(4.5) - 0.9163182006733847)).toBeLessThanOrEqual(1e-12)
    expect(range.critical95()).toBeGreaterThan(studentizedRange(141, Infinity).critical95())
  })
  it('有限自由度保留尾概率，df 不足时不作学生化极差比较', () => {
    const range = studentizedRange(100, 2)
    expect(range.p(Number.MIN_VALUE)).toBe(1)
    expect(range.p(1e155)).toBeGreaterThan(0)
    expect(range.p(NaN)).toBeNaN()
    expect(range.p(0)).toBe(1)
    expect(range.p(Infinity)).toBe(0)
    expect(studentizedRange(3, 1.9).critical95()).toBeNaN()
  })
  it('无穷自由度的极远尾仍可表示', () => {
    // At q = 40, simultaneous exceedances contribute less than binary64 rounding error.
    const single = t2p(40 / Math.SQRT2, Infinity)
    expect(Math.abs(studentizedRange(4, Infinity).p(40) / (6 * single) - 1)).toBeLessThan(1e-12)
  })
  it('不平衡三组及小数自由度的置信区间', () => {
    const fit = welchAnova(samples)
    expect(fit.f).toBeCloseTo(12.49044416995812, 11)
    expect(fit.df2).toBeCloseTo(5.541840016429852, 11)
    expect(fit.p).toBeCloseTo(0.008847756352272262, 12)
    const pairs = [
      [
        0, 1, -3, 3.669724770642202, 1.8973665961010275, 0.4534408356319138, -11.311733364259089,
        5.311733364259089,
      ],
      [
        0, 2, -4.25, 6.248374512353707, 7.479002866089018, 0.003955452382198839, -6.687619256461015,
        -1.8123807435389852,
      ],
      [
        1, 2, -1.25, 3.195581488002672, 0.8201498277207122, 0.839238214876337, -9.90559070494111,
        7.40559070494111,
      ],
    ]
    for (const [i, j, d, df, q, p, low, high] of pairs) {
      const pair = fit.compare(i, j)
      expect(pair.diff).toBe(d)
      expect(pair.df).toBeCloseTo(df, 12)
      expect(pair.q).toBeCloseTo(q, 12)
      expect(pair.p).toBeCloseTo(p, 12)
      expect(pair.low).toBeCloseTo(low, 12)
      expect(pair.high).toBeCloseTo(high, 12)
    }
  })
  it('两组保持 t 检验等价性，多组仅对自由度不足的比较留空', () => {
    const first = [
      [1, 101],
      [1, 2],
    ]
    const fit = welchAnova(first)
    const pair = fit.compare(0, 1)
    expect(pair.df).toBeLessThan(2)
    expect(pair.p).toBeCloseTo(fit.p, 12)
    expect(fit.f).toBeCloseTo(pair.q ** 2 / 2, 12)
    const three = welchAnova([...first, [2, 3]])
    expect(three.compare(0, 1).low).toBeNaN()
    expect(three.compare(1, 2).df).toBe(2)
    expect(three.compare(1, 2).p).toBeGreaterThan(0)
  })
  it('按数值组序相减，丢弃缺失组和非有限观测，拒绝常数组', async () => {
    const data = samples.flatMap((values, i) => values.map((y) => ({ y, g: [2, 10, 11][i] })))
    const opts = { value: 'y', group: 'g' }
    const report = await welchAnalysis(
      [{ y: 1 }, { y: NaN, g: 20 }, ...data.toReversed()],
      opts,
      signal,
    )
    expect(report).toContain('| 2 | 10 | <i>-3.000</i>')
    expect(report).toContain('因缺失排除 2 条')
    expect(() =>
      welchAnova([
        [1, 1],
        [2, 3],
      ]),
    ).toThrow('组内有变异')
    expect(() => welchAnova([[1], [2, 3]])).toThrow('至少需要两条')
  })
})

describe('Pearson 检验力 · R qt、pnorm 与 uniroot', () => {
  const opts = { kind: 'correlation' as const, alpha: 0.05, effect: 0.3, target: 0.8 }
  it('单尾和双尾取满足目标的最小样本，招募人数向上取整', async () => {
    const v = { ...opts, mode: 'size' as const, loss: 10 }
    const report = await powerReport([], v, signal)
    expect(report).toContain('| \\|ρ\\| | 有效 N | 设计检验力 |')
    expect(report).toContain('| 0.3 | 85 | 0.804396')
    expect(report).toContain('95 人')
    expect(await powerReport([], { ...v, alternative: 'one' }, signal)).toContain(
      '| 0.3 | 67 | 0.802389',
    )
    expect(await powerReport([], { ...opts, mode: 'power', number: 84 }, signal)).toContain(
      '0.799647',
    )
  })
  it('灵敏度、最小有效样本与人数上限', async () => {
    const v = { ...opts, mode: 'sensitivity' as const, number: 34 }
    expect(await powerReport([], v, signal)).toContain('0.459689')
    expect(await powerReport([], { ...v, alternative: 'one' }, signal)).toContain('0.413668')
    expect(await powerReport([], { ...v, number: 4 }, signal)).toContain('0.986849')
    await expect(powerReport([], { ...v, number: 3 }, signal)).rejects.toThrow('4 对')
    await expect(powerReport([], { ...opts, mode: 'size', effect: 1e-6 }, signal)).rejects.toThrow(
      '100 万',
    )
  })
  it('双侧与单侧 t 临界值能按小数自由度和极端尾部反查', () => {
    expect(p2t(0.05, 20)).toBeCloseTo(2.085963447265865, 12)
    expect(p2t(0.5, 1.8)).toBeCloseTo(0.8346799886418447, 12)
    expect(p2t(0.95, 12, false)).toBeCloseTo(-p2t(0.05, 12, false), 12)
    for (const df of [1, 3.2, 100, 1e4]) expect(t2p(p2t(1e-15, df), df) / 1e-15).toBeCloseTo(1, 9)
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
