import { describe, expect, it } from 'vite-plus/test'

import { welchAnova } from '../src/core/anova/welch'
import { studentizedRange } from '../src/core/distribution/range'
import { p2t, t2p } from '../src/core/distribution/t'
import { mcnemar } from '../src/core/nonparam/mcnemar'
import { partialCorrelation } from '../src/correlation'
import { adjustPValues as adjust } from '../src/distributions'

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
  it('对称、相差一对和零不一致对', () => {
    expect(mcnemar(0, 0)).toBeNull()
    for (const n of [2, 3]) expect(mcnemar(2, n)).toEqual({ chi: 0, p: 1, exact: 1 })
  })
})

describe('偏相关 · R cor(resid(lm(cbind(x,y,z) ~ a+b)))', () => {
  const [x, y, z, a, b] = [
    [12, 14, 18, 21, 21, 40, 13, 4, 8, 19, 23],
    [2, 5, 7, 8, 9, 11, 3, 2, 5, 7, 9],
    [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6],
    [0, 4, 2, 5, 7, 2, 7, 3, 0, 9, 1],
    [4, 3, 8, 5, 8, 9, 2, 3, 6, 7, 8],
  ]

  it('多控制变量的偏相关、Fisher 区间、双侧概率和 Holm 校正与 R 一致', () => {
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

    const results = [
      [x, y],
      [x, z],
      [y, z],
    ].map(([first, second]) => partialCorrelation(first, second, [a, b]))
    const adjusted = adjust(
      results.map((result) => result.p),
      'holm',
    )
    expected.forEach(([r, low, high, p, q], i) => {
      expect(results[i]).toMatchObject({
        r: expect.closeTo(r, 12),
        ci: [expect.closeTo(low, 12), expect.closeTo(high, 12)],
        p: expect.closeTo(p, 12),
        df: 7,
      })
      expect(adjusted[i]).toBeCloseTo(q, 12)
    })
  })

  it('列平移、缩放、改变控制变量顺序后 BH 校正的概率不变', () => {
    const shifted = x.map((value) => value + 1e12)
    const controls = [b.map((value) => value * 1e5), a.map((value) => value * 1e-7)]
    const ps = [
      [shifted, y],
      [shifted, z],
      [y, z],
    ].map(([first, second]) => partialCorrelation(first, second, controls).p)
    expect(adjust(ps, 'BH')[1]).toBeCloseTo(0.54722995569325805, 12)
  })

  it('共线、无变异和控制后无残差时拒绝计算', () => {
    expect(() => partialCorrelation(x, y, [a, a.map((value) => value * 2)])).toThrow('共线')
    expect(() => partialCorrelation(x, y, [a, b.map(() => 1)])).toThrow('共线')
    const fitted = a.map((value, i) => 3 * value - 2 * b[i] + 7)
    expect(() => partialCorrelation(fitted, y, [a, b])).toThrow('共线')
  })
})

it('不可检验项占用比较名额，缺失值不参与 Holm 或 BH 排序', () => {
  const ps = [0.01, NaN, 0.03, 0.04]
  expect(adjust(ps, 'holm')).toEqual([0.04, NaN, 0.09, 0.09])
  expect(adjust(ps, 'BH')).toEqual([0.04, NaN, 0.16 / 3, 0.16 / 3])
  expect(adjust(ps, 'bonferroni')).toEqual([0.04, NaN, 0.12, 0.16])
})

const samples = [
  [1, 3, 2, 5, 4],
  [2, 8, 3, 11],
  [6, 6.5, 7, 7.5, 8, 8.5],
]
describe('Welch 与 Games–Howell', () => {
  // studentized_range.py, checked at 100 and 150 decimal digits.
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
  it('拒绝常数组和记录不足的组', () => {
    expect(() =>
      welchAnova([
        [1, 1],
        [2, 3],
      ]),
    ).toThrow('组内有变异')
    expect(() => welchAnova([[1], [2, 3]])).toThrow('至少需要两条')
  })
})

it('双侧与单侧 t 临界值能按小数自由度和极端尾部反查', () => {
  expect(p2t(0.05, 20)).toBeCloseTo(2.085963447265865, 12)
  expect(p2t(0.5, 1.8)).toBeCloseTo(0.8346799886418447, 12)
  expect(p2t(0.95, 12, false)).toBeCloseTo(-p2t(0.05, 12, false), 12)
  for (const df of [1, 3.2, 100, 1e4]) expect(t2p(p2t(1e-15, df), df) / 1e-15).toBeCloseTo(1, 9)
})
