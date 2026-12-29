import {
  c2p,
  cronbachAlpha,
  describe as summarize,
  f2p,
  icc,
  independentTTest,
  itemAnalysis,
  kappa,
  kmeans1d,
  kolmogorovSmirnov,
  kurtosis,
  kurtosisTest,
  linearRegression,
  mean,
  median,
  mcnemar,
  oneSampleTTest,
  oneWayAnova,
  pairedTTest,
  partialCorrelation,
  p2c,
  p2f,
  p2t,
  p2z,
  pearson,
  quantile,
  ranks,
  repeatedMeasuresAnova,
  roc,
  skewness,
  skewnessTest,
  std,
  sum,
  t2p,
  vari,
  welchAnova,
  welchTTest,
} from 'psychpen'
import { PearsonCorrTest, pearsonSample } from 'psychpen/correlation'
import { LinearRegressionStandard } from 'psychpen/regression'
import { describe, expect, it } from 'vite-plus/test'

describe('分位数与尾概率', () => {
  it('中位数和四分位数在端点的和或差溢出时仍与 R 的 quantile 一致', () => {
    for (const [values, expected] of [
      [
        [1e308, 1.5e308],
        [1.125e308, 1.25e308, 1.375e308],
      ],
      [
        [-1e308, 1e308],
        [-5e307, 0, 5e307],
      ],
      [
        [-1e308, -1e308, 1e308, 1e308],
        [-1e308, 0, 1e308],
      ],
    ]) {
      const result = summarize(values)
      expect(median(values)).toBe(quantile(values, 0.5))
      expect([result.q1, result.median, result.q3].map((v) => v / 1e308)).toEqual(
        expected.map((v) => expect.closeTo(v / 1e308, 14)),
      )
    }
    expect(median([Number.MIN_VALUE, Number.MIN_VALUE])).toBe(Number.MIN_VALUE)
    expect(sum([1e308, 1e308, 1, -1e308, -1e308])).toBe(1)
    expect(sum([1e308, 1e308])).toBe(Infinity)
  })
  // R 4.6 qnorm(p), including the smallest subnormal and the largest double below 1.
  it.each([
    [Number.MIN_VALUE, -38.467405617144344],
    [1e-280, -35.783421394663023],
    [1e-100, -21.273453560965322],
    [1e-10, -6.3613409024040566],
    [0.075, -1.4395314709384559],
    [0.975, 1.9599639845400534],
    [1 - Number.EPSILON / 2, 8.209536151601386],
  ])('qnorm(%d)', (p, expected) => {
    expect(p2z(p)).toBeCloseTo(expected, 13)
  })
  it('大自由度下的尾概率与 R 的 pt、pf、pchisq 和 pbinom 一致', () => {
    expect(t2p(3, 1e10)).toBeCloseTo(0.002699796069907954, 15)
    expect(p2t(0.05, 1e9)).toBeCloseTo(1.959963986912325, 13)
    expect(f2p(1, 1e9, 1e9)).toBe(0.5)
    expect(f2p(1 + 1e-8, 1e9, 1e9)).toBeCloseTo(0.4999369216876115, 11)
    // R approximates qf at large df. The reference uses a ratio of beta quantiles.
    const f = p2f(0.05, 1e9, 1e9)
    expect(f).toBeCloseTo(1.0001040350888992, 12)
    expect(f2p(f, 1e9, 1e9)).toBeCloseTo(0.05, 10)
    expect(c2p(1e9, 1e9)).toBeCloseTo(0.49999405291961274, 14)
    expect(c2p(2e6 - 300, 2e6)).toBeCloseTo(0.5594891533280131, 13)
    expect(c2p(2e6 + 300, 2e6)).toBeCloseTo(0.44025377763922574, 13)
    expect(p2c(0.05, 1e9) / 1000073561.2274694).toBeCloseTo(1, 14)
    expect(mcnemar(49990000, 50010000)?.exact).toBeCloseTo(0.0455110626296157, 12)
  })
  it('双尾、单尾和极端分位点分别反算', () => {
    expect(t2p(1e200, 1) * 1e200).toBeCloseTo(2 / Math.PI, 14)
    expect(p2t(0.875, 7, false)).toBeCloseTo(-p2t(0.125, 7, false), 14)
    expect(p2f(0.1, 37, 11.4, true)).toBeCloseTo(2.496154796098101, 13)
    for (const p of [1e-100, 1e-24, 1e-10, 0.05, 0.5, 0.99]) {
      expect(t2p(p2t(p, 3.5), 3.5) / p).toBeCloseTo(1, 11)
      expect(c2p(p2c(p, 19), 19) / p).toBeCloseTo(1, 11)
      expect(f2p(p2f(p, 4, 3), 4, 3) / p).toBeCloseTo(1, 11)
    }
  })
  it('无限自由度下的 t 和 F 分布分别退化为正态和卡方均方', () => {
    expect(t2p(2, Infinity)).toBeCloseTo(0.0455002638963584, 14)
    expect(p2t(0.05, Infinity)).toBeCloseTo(1.959963984540054, 14)
    expect(p2f(0.05, 1, Infinity)).toBeCloseTo(p2c(0.05, 1), 13)
    expect(f2p(3, 1, Infinity)).toBeCloseTo(c2p(3, 1), 14)
    expect(f2p(1 / 3, Infinity, 1)).toBeCloseTo(1 - c2p(3, 1), 14)
    expect(f2p(1, Infinity, Infinity)).toBe(0.5)
    expect(p2f(0.95, Infinity, Infinity)).toBe(1)
    expect(c2p(3, Infinity)).toBe(1)
    expect(p2c(0.5, Infinity)).toBe(Infinity)
  })
  it('t² 或 F 的自由度比溢出时仍能保留可表示的尾概率', () => {
    // R gives 2 * pt(-1e155, 1.5). The closed form at df = 2 also checks subnormal probabilities.
    expect(t2p(1e155, 1.5) / 2.3848964811112735e-233).toBeCloseTo(1, 12)
    expect(t2p(1e155, 2)).toBe(1e-310)
    expect(p2t(1e-310, 2) / 1e155).toBeCloseTo(1, 13)
    for (const df of [1.01, 1.5, 1.9, 2, 2.05]) {
      const t = p2t(1e-310, df)
      expect(Number.isFinite(t)).toBe(true)
      expect(t2p(t, df) / 1e-310).toBeCloseTo(1, 11)
    }
    // The exact upper tail of F(100, 2) is 1 − (1 + 0.02/F)^(-50).
    expect(f2p(1e308, 100, 2) / -Math.expm1(-50 * Math.log1p(0.02 / 1e308))).toBeCloseTo(1, 11)
    const f = p2f(1e-154, 100, 1)
    expect(Number.isFinite(f)).toBe(true)
    expect(f2p(f, 100, 1) / 1e-154).toBeCloseTo(1, 11)
  })
})

describe('并列分数与量尺变化', () => {
  it('各变量单位不同时偏相关不变，必须返回原始平方和的模型提示调整单位', () => {
    const x = [1, 3, 4, 2, 1, 8],
      y = [5, 2, 4, 3, 6, 7],
      z = [1, 2, 2, 1, 1, 2]
    const expected = partialCorrelation(x, y, [z])
    for (const power of [-700, 700]) {
      const scaled = x.map((v) => v * 2 ** power)
      const other = y.map((v) => v * 2 ** power)
      const control = z.map((v) => v * 2 ** -power)
      const result = partialCorrelation(scaled, y, [control])
      expect(result.r).toBeCloseTo(expected.r, 14)
      expect(result.p).toBeCloseTo(expected.p, 14)
      expect(() => linearRegression(scaled, other)).toThrow(RangeError)
      expect(() => oneWayAnova(scaled, z)).toThrow(RangeError)
      expect(() => repeatedMeasuresAnova([scaled, other])).toThrow(RangeError)
      expect(() => welchAnova([scaled, other])).toThrow(RangeError)
    }
  })
  // Original-scale references from R 4.6.2 t.test, sd, central moments and nortest::lillie.test.
  it.each([
    [2 ** 51, 0],
    [0, -700],
    [0, -330],
    [0, 330],
    [0, 700],
  ])('平移 %d 并乘 2^%i 后保留分布形状和 t 检验结果', (shift, power) => {
    const unit = 2 ** power
    const transform = (value: number) => (value + shift) * unit
    const a = [-3, -3, -1, 0, 0, 2, 3, 5, 7, 11, 15].map(transform)
    const b = [-2, -1, 0, 0, 0, 1, 1, 2, 5, 5, 6].map(transform)
    expect(std(a) / unit).toBeCloseTo(5.780846116113265, 13)
    expect(summarize(a).sd / unit).toBeCloseTo(5.780846116113265, 13)
    expect(skewnessTest(a).skewness).toBeCloseTo(0.807489460568451, 13)
    expect(kurtosisTest(a).kurtosis).toBeCloseTo(-0.405246631089999, 13)
    expect(kurtosis(a, false)).toBeCloseTo(2.594753368910001, 13)
    expect(skewness(a, false)).toBeCloseTo(0.807489460568451, 13)
    expect(kolmogorovSmirnov(a).d).toBeCloseTo(0.168893740400686, 13)
    const checks = [
      [oneSampleTTest(a, { mu: transform(1.5) }), 1.017060669177514, 10, 0.333099851111916],
      [independentTTest(a, b), 0.900281849795106, 20, 0.378683285745254],
      [welchTTest(a, b), 0.900281849795106, 14.051388768870952, 0.383140775209162],
      [pairedTTest(a, b), 1.741727144353602, 10, 0.112171194474447],
    ] as const
    for (const [result, t, df, p] of checks) {
      expect(result.t).toBeCloseTo(t, 12)
      expect(result.df).toBeCloseTo(df, 11)
      expect(result.p).toBeCloseTo(p, 12)
    }
  })
  it('中间平方和超出范围时仍返回可表示的方差', () => {
    const x = Array.from({ length: 128 }, (_, i) => (i % 2 ? 2 ** 510 : -(2 ** 510)))
    expect(vari(x) / 2 ** 1020).toBeCloseTo(128 / 127, 14)
    expect(summarize(x).variance).toBe(vari(x))
    expect(skewness([1, 2, Infinity])).toBeNaN()
    expect(kurtosis([1, 1, 1, 1])).toBeNaN()
  })
  it.each([-700, -330, 330, 700])('评分乘以 2^%i 后，六种 ICC 和区间保持不变', (power) => {
    const scores = [
      [1, 2, 5, 3, 3, 4, 1],
      [2, 2, 4, 4, 3, 4, 1],
      [1, 3, 5, 3, 4, 5, 2],
    ]
    const expected = icc(scores)
    const result = icc(scores.map((col) => col.map((x) => x * 2 ** power)))
    for (const [i, r] of result.entries()) {
      for (const key of ['icc', 'low', 'high', 'f', 'p'] as const)
        expect(r[key]).toBeCloseTo(expected[i][key], 12)
    }
  })
  it.each([31, 32, 4096, 4097])('整数桶和排序路径都保留并列平均秩，n = %i', (n) => {
    const scores = Array.from({ length: n }, (_, i) => (i % 11) - 5)
    for (const high of [0, 0.5, 4090, 4091, 1e14]) {
      const x = [...scores.slice(1), high]
      const original = x.slice()
      const result = ranks(x)
      const positions = new Map<number, number>()
      let tied = 0
      for (const score of new Set(x)) {
        const equal = x.filter((v) => v === score).length
        positions.set(score, x.filter((v) => v < score).length + (equal + 1) / 2)
        if (equal > 1) tied += equal
      }
      expect(result.values).toEqual(x.map((v) => positions.get(v)))
      expect(result.tied).toBe(tied)
      expect(x).toEqual(original)
    }
  })
  it('大幅平移后，相关矩阵、单次相关和两种回归输入仍一致', () => {
    const a = Array.from({ length: 257 }, (_, i) => i % 11)
    const b = a.map((x, i) => 3 * x + (i % 7))
    const x = a.map((v) => v + 2 ** 51),
      y = b.map((v) => v - 2 ** 50)
    const direct = pearson(x, y)
    const prepared = new PearsonCorrTest(pearsonSample(x), pearsonSample(y))
    expect(direct.r).toBe(pearson(a, b).r)
    expect(prepared.r).toBe(direct.r)
    expect(prepared.ci).toEqual(direct.ci)
    expect(vari(x)).toBe(vari(a))
    expect(summarize(x).variance).toBe(vari(a))
    expect(mean(x)).toBe(mean(a) + 2 ** 51)
    expect(sum([1e25, 1, -1e25])).toBe(1)
    expect(mean([1e308, 1.5e308])).toBe(1.25e308)
    const column = linearRegression(x, y),
      row = new LinearRegressionStandard(
        x.map((v) => [v]),
        y,
      )
    expect(row.coefficients).toEqual(column.coefficients)
    expect(row.standardErrors).toEqual(column.standardErrors)
    expect(column.coefficients[1]).toBe(linearRegression(a, b).coefficients[1])
    for (const factor of [1e-200, 1e-162, 1e-90, 1e-82, 1e100, 1e200]) {
      expect(
        pearson(
          a.map((v) => v * factor),
          b.map((v) => v * factor),
        ).r,
      ).toBeCloseTo(direct.r, 12)
    }
  })
  it('整数、负数、空档和负零在频数统计和连续值排序中得到相同分组', () => {
    const scores = Array.from({ length: 600 }, (_, i) => [-7, -5, 0, 2, 5, 13][i % 6])
    const shifted = scores.map((x) => x + 0.5)
    const sorted = scores.toSorted((a, b) => a - b)
    const v = summarize(scores)
    expect([v.unique, v.min, v.q1, v.median, v.q3, v.max]).toEqual([
      6,
      sorted[0],
      -5,
      1,
      5,
      sorted.at(-1),
    ])
    const signed = scores.slice()
    signed[2] = -0
    for (let k = 1; k <= 6; k++) {
      const expected = kmeans1d(shifted, k)
      expect(kmeans1d(scores, k)).toEqual(expected)
      expect(kmeans1d(signed, k)).toEqual(expected)
    }
  })
  it('不同列长和计分原点下的 α 与整数平方和公式一致', () => {
    for (const n of [2, 3, 4, 5, 6, 7, 127, 128, 129, 130, 131, 259]) {
      const x = Array.from({ length: n }, (_, i) => i % 7)
      const items = [x, x.map((v) => 2 * v), x.map((v, i) => v + (i % 3))]
      const total = x.map((_, i) => items[0][i] + items[1][i] + items[2][i])
      const ss = (v: number[]) => n * sum(v.map((a) => a * a)) - sum(v) ** 2
      const expected = 1.5 * (1 - sum(items.map(ss)) / ss(total))
      const shifted = items.map((col, j) => col.map((v) => v + (j - 1) * 2 ** 51))
      expect(cronbachAlpha(shifted)).toBeCloseTo(expected, 14)
      expect(cronbachAlpha(shifted)).toBe(cronbachAlpha(items))
      for (const factor of [1e-200, 1e200])
        expect(cronbachAlpha(items.map((col) => col.map((v) => factor * v)))).toBeCloseTo(
          expected,
          13,
        )
    }
  })
  it('α 对每个位置都检查有限数值，拒绝变长列和不变的总分', () => {
    const x = [0, 1, 2, 3, 4, 5, 6]
    for (const i of x) {
      for (const invalid of [Infinity, NaN])
        expect(() => cronbachAlpha([x, x.with(i, invalid)])).toThrow(TypeError)
      const strings = x.map((v) => (v === i ? '1' : v))
      // @ts-expect-error JavaScript callers can supply a string in a numeric column.
      expect(() => cronbachAlpha([x, strings])).toThrow(TypeError)
    }
    expect(() => cronbachAlpha([x, x.slice(1)])).toThrow(RangeError)
    expect(() => cronbachAlpha([x, x.toReversed()])).toThrow()
    expect(() =>
      cronbachAlpha([x, x.map((v) => -v)].map((a) => a.map((v) => 1e-200 * v))),
    ).toThrow()
  })
  it.each([-700, -330, 330, 700])('量尺乘以 2^%i 后项目分析与单独计算的 α 一致', (exponent) => {
    const unit = 2 ** exponent
    const items = [
      [1, 1, 2, 3, 4, 3, 4, 5],
      [5, 4, 5, 3, 2, 1, 2, 1],
      [1, 2, 2, 3, 4, 4, 4, 5],
    ]
    const analyze = (k: number) =>
      itemAnalysis(
        items.map((col) => col.map((v) => v * k)),
        { lower: k, upper: 5 * k, reverse: [1] },
      )
    const ref = analyze(1)
    const result = analyze(unit)
    expect(result.alpha).toBe(cronbachAlpha(result.scores))
    expect(result.alpha).toBeCloseTo(ref.alpha, 14)
    expect(result.totalMean / unit).toBeCloseTo(ref.totalMean, 14)
    expect(result.totalSD / unit).toBeCloseTo(ref.totalSD, 14)
    for (const [i, d] of result.details.entries()) {
      const item = ref.details[i]
      for (const key of ['discrimination', 'difficulty', 'citc', 'alphaIfDeleted'] as const)
        expect(d[key]).toBeCloseTo(item[key], 14)
      expect(d.mean / unit).toBeCloseTo(item.mean, 14)
      expect(d.sd / unit).toBeCloseTo(item.sd, 14)
    }
  })
  it('反向计分后，分组切点并列按比例分配，改变行序不改变区分度', () => {
    const items = [
      [1, 1, 2, 3, 4, 3, 4, 5],
      [1, 2, 1, 3, 4, 5, 4, 5],
      [1, 2, 2, 3, 4, 4, 4, 5],
    ]
    const opts = { lower: 1, upper: 5 }
    const a = itemAnalysis(items, opts)
    const reversed = items.map((col, j) => col.toReversed().map((v) => (j === 1 ? 6 - v : v)))
    const b = itemAnalysis(reversed, { ...opts, reverse: [1] })
    expect(a.alpha).toBe(cronbachAlpha(items))
    expect(a.tailSize).toBe(2)
    for (const [i, d] of a.details.entries()) {
      expect(d.discrimination).toBeCloseTo(b.details[i].discrimination, 14)
      expect(d.citc).toBeCloseTo(b.details[i].citc, 14)
      expect(d.alphaIfDeleted).toBeCloseTo(cronbachAlpha(items.filter((_, j) => j !== i)), 14)
    }
    const flat = itemAnalysis(
      [
        [1, 2, 3, 4],
        [1, 2, 3, 4],
        [4, 3, 2, 1],
      ],
      opts,
    )
    expect(flat.details[0].citc).toBeNaN()
    expect(flat.details[0].alphaIfDeleted).toBeNaN()
  })
  it('并列 ROC 的放置值与逐对计数一致，区间使用正态分位点', () => {
    const a = [1, 2, 2, 3, 4, 4, 4, 4],
      b = [1, 1, 2, 2, 3, 3, 3, 4]
    const v = roc([...a, ...b], [...a.map(() => 1), ...b.map(() => 0)])
    const pos = a.map((x) => b.reduce((s, y) => s + win(x, y), 0) / b.length)
    const neg = b.map((y) => a.reduce((s, x) => s + win(x, y), 0) / a.length)
    expect(v.auc).toBe(pos.reduce((s, p) => s + p, 0) / pos.length)
    expect(v.se).toBeCloseTo(Math.sqrt(vari(pos) / a.length + vari(neg) / b.length), 14)
    expect(v.ci?.[0]).toBeCloseTo(v.auc - 1.959963984540054 * v.se, 14)
    const k = kappa([
      [24, 5],
      [7, 23],
    ])
    expect(k.ci?.[1]).toBeCloseTo(k.kappa + 1.959963984540054 * k.se, 14)
  })
})

const win = (x: number, y: number) => Number(x > y) + Number(x === y) / 2
