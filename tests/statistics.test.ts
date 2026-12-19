import { describe, expect, it, vi } from 'vite-plus/test'

import { boxSummary } from '../src/lib/calculates/boxPlot'
import { tTestReport } from '../src/lib/calculates/tTest'
import {
  AlphaRealiability,
  HalfRealiability,
  LinearRegressionOne,
  LinearRegressionStandard,
  OneSampleKSTest,
  KurtosisTest,
  SkewnessTest,
  OneSampleTTest,
  TwoSampleTTest,
  PeerSampleTTest,
  WelchTTest,
  PearsonCorrTest,
  OneWayAnova,
  PeerAnova,
  SimpleMediationModel,
  mean,
  std,
  quantile,
  mode,
  f2p,
  p2f,
  t2p,
  p2t,
} from '../src/lib/statistics'
import { formatCoefficient, jsArrayToRMatrix, markCoefficient, markS } from '../src/lib/utils'

it('回归方程只去除机器舍入产生的尾数，保留小斜率和大截距', () => {
  expect(formatCoefficient(2.0000000000000018)).toBe('2')
  expect(formatCoefficient(0.09999999999999984)).toBe('0.1')
  for (const value of [1.000000001, 7.397683937294e-10, 1700000000.000004]) {
    expect(Number(formatCoefficient(value))).toBe(value)
  }
  expect(markCoefficient(-1.4e-8, 0.0012)).toBe('<i>-1.400e-8**</i>')
})

const x = [1, 3, 4, 7, 8, 11, 13, 16]
const y = [2, 2, 5, 9, 5, 14, 10, 17]
const z = [3, 1, 7, 8, 6, 17, 8, 12]

describe('统计量与 R 参考值一致', () => {
  it('接近正负一的统计量舍入后仍保留整数位', () => {
    expect(markS(0.9999)).toBe('<i>1.000</i>')
    expect(markS(-0.9999)).toBe('<i>-1.000</i>')
    expect(markS(-0.5)).toBe('<i>-.500</i>')
    expect(markS(-0.0001)).toBe('<i>.000</i>')
  })
  it('箱线图使用四分位距界限内的实际观测，保留离群值和原始顺序', () => {
    const data = [100, 3, 4, -100, 2, 1, 5]
    expect(boxSummary(data)).toEqual({ box: [1, 1.5, 3, 4.5, 5], outliers: [-100, 100] })
    expect(data[0]).toBe(100)
    expect(boxSummary([2])).toEqual({ box: [2, 2, 2, 2, 2], outliers: [] })
    expect(() => boxSummary([])).toThrow()
  })
  it('众数为观察到的值，全不重复时不报告众数', () => {
    expect(mode([1, 2, 6, 7])).toBeUndefined()
    expect(mode([10, 10, 8, 8, 1])).toBe(8)
    expect(mode([10, 8, 1, 10])).toBe(10)
  })
  it('分位数包含右端点和单个有效值', () => {
    expect(quantile([7], 0.25)).toBe(7)
    expect(quantile(x, 1)).toBe(16)
    expect(quantile(x, 0.75)).toBe(11.5)
  })
  it('单样本、配对、独立样本及 Welch 的双尾 t.test', () => {
    const one = new OneSampleTTest(x, 5)
    expect(one.t).toBeCloseTo(1.565469547464, 8)
    expect(one.p).toBeCloseTo(0.1614531656285, 8)
    expect(one.ci[0]).toBeCloseTo(3.532344638647, 6)
    expect(new PeerSampleTTest(x, y).p).toBeCloseTo(0.8786167677584, 8)
    expect(new TwoSampleTTest(x, y).p).toBeCloseTo(0.96339658076181, 8)
    const welch = new WelchTTest(x, y)
    expect(welch.df).toBeCloseTo(13.95356657002363, 8)
    expect(welch.p).toBeCloseTo(0.96339875344735, 8)
  })
  it('cor.test 以及 lm(y ~ x) 和 lm(y ~ x + z)', () => {
    const cor = new PearsonCorrTest(x, y)
    expect(cor.r).toBeCloseTo(0.9145257127729, 9)
    expect(cor.p).toBeCloseTo(0.001462788386327, 8)
    const simple = new LinearRegressionOne(x, y)
    expect(simple.b0).toBeCloseTo(0.3699536730642, 9)
    expect(simple.b1).toBeCloseTo(0.9688947716744, 9)
    expect(simple.p).toBeCloseTo(cor.p, 8)
    const multi = new LinearRegressionStandard(
      x.map((v, i) => [v, z[i]]),
      y,
    )
    expect(multi.coefficients[0]).toBeCloseTo(-0.7721014492754, 9)
    expect(multi.coefficients[1]).toBeCloseTo(0.6065217391304, 9)
    expect(multi.coefficients[2]).toBeCloseTo(0.5155797101449, 9)
  })
  it('aov 单因素与重复测量', () => {
    const independent = new OneWayAnova(x, [1, 1, 1, 2, 2, 2, 3, 3])
    expect(independent.f).toBeCloseTo(23.977803738317764, 8)
    expect(independent.p).toBeCloseTo(0.0027393348640497, 8)
    const repeated = new PeerAnova([x, y, z])
    expect(repeated.f).toBeCloseTo(0.02928870292887, 8)
    expect(repeated.p).toBeCloseTo(0.97119539536091, 8)
  })
  it('TukeyHSD 按四个组计算 95% 临界差与调整后 p 值', () => {
    const tests = new OneWayAnova(x, [1, 1, 2, 2, 3, 3, 4, 4]).tukey()
    expect(tests).toHaveLength(6)
    expect(tests[0].HSD).toBeCloseTo(8.013486171372, 5)
    expect(tests[0].p).toBeCloseTo(0.397804169039, 6)
  })
  it('克伦巴赫 α 按被试分组，保留组内全部题项', () => {
    // 3/2 * (1 - (var(x)+var(y)+var(z))/var(x+y+z))
    const items = [x, y, z]
    expect(new AlphaRealiability(items).alpha[0]).toBeCloseTo(0.9421727558674, 9)
    const split = new AlphaRealiability(items, [1, 1, 1, 1, 2, 2, 2, 2])
    expect(split.alpha[0]).toBeCloseTo(0.9440789473684, 9)
    expect(split.alpha[1]).toBeCloseTo(0.8346268656716, 9)
    expect(new HalfRealiability([x, x], [y, y]).r[0]).toBeCloseTo(0.9553548502081, 9)
  })
  it('传给 R 的项目矩阵按每行一个被试排列', () => {
    expect(
      jsArrayToRMatrix(
        [
          [1, 2, 3],
          [4, 5, 6],
        ],
        true,
      ),
    ).toBe('t(matrix(c(1, 2, 3, 4, 5, 6), nrow = 2, byrow = TRUE))')
  })
  it('总效应来自 lm(y ~ x)，并等于直接效应与间接效应之和', () => {
    const model = new SimpleMediationModel(x, z, y)
    expect(model.a).toBeCloseTo(0.702845797485, 9)
    expect(model.b).toBeCloseTo(0.515579710145, 9)
    expect(model.c).toBeCloseTo(0.9688947716744, 9)
    expect(model.ab).toBeCloseTo(0.362373032544, 9)
    expect(model.cPrime + model.ab).toBeCloseTo(model.c, 9)
    expect(
      new LinearRegressionOne(
        x,
        y.map((v) => -v),
      ).t,
    ).toBeCloseTo(-5.5376206329, 7)
    // 固定每次重抽的行号为 0...7，验证 X、M、Y 成对抽样以及所有路径的区间。
    let index = 0
    const random = vi
      .spyOn(Math, 'random')
      .mockImplementation(() => (index++ % x.length) / x.length)
    try {
      const intervals = model.bootstrap(100)
      for (const k of ['a', 'b', 'c', 'cPrime', 'ab'] as const) {
        expect(intervals[k][0]).toBeCloseTo(model[k], 8)
        expect(intervals[k][1]).toBeCloseTo(model[k], 8)
      }
    } finally {
      random.mockRestore()
    }
  })
  it('t 和 F 分布的双向转换', () => {
    expect(p2t(0.5, 12)).toBeCloseTo(0.695482865512, 7)
    expect(p2t(0.5, 12, false)).toBe(0)
    expect(f2p(0, 3, 12, true)).toBe(0)
    expect(t2p(p2t(0.05, 12), 12)).toBeCloseTo(0.05, 7)
    expect(f2p(p2f(0.01, 3, 12), 3, 12)).toBeCloseTo(0.01, 7)
  })
})

describe('假设方向与边界样本', () => {
  it('单尾 p 值保留符号，置信区间与 R t.test 的方向一致', () => {
    const less = new OneSampleTTest(x, 5, 'less')
    const greater = new OneSampleTTest(x, 5, 'greater')
    expect(less.p).toBeCloseTo(0.9192734171857, 9)
    expect(greater.p).toBeCloseTo(0.08072658281427, 9)
    expect(less.ci[0]).toBe(Number.NEGATIVE_INFINITY)
    expect(less.ci[1]).toBeCloseTo(11.3544119748018, 6)
    expect(greater.ci[0]).toBeCloseTo(4.39558802519816, 6)
    expect(greater.ci[1]).toBe(Number.POSITIVE_INFINITY)
  })
  it('配对、独立与 Welch 使用相同的相减方向', () => {
    for (const Test of [TwoSampleTTest, PeerSampleTTest, WelchTTest]) {
      const greater = new Test(x, y, 'greater')
      const less = new Test(y, x, 'less')
      expect(greater.p).toBeGreaterThan(0.5)
      expect(greater.p).toBeCloseTo(less.p, 12)
      expect(greater.ci[0]).toBeCloseTo(-less.ci[1], 10)
    }
  })
  it('报告中明确标注配对方向与单侧区间', () => {
    const rows = x.map((a, i) => ({ a, b: y[i] }))
    const report = tTestReport(rows, {
      kind: 'paired',
      variable1: 'a',
      variable2: 'b',
      alpha: 0.05,
      alternative: 'less',
      expect: 0,
    })
    expect(report).toContain('均值差按“a”减“b”计算')
    expect(report).toContain('左尾')
    expect(report).toContain('(−∞,')
    expect(report).not.toMatch(/NaN|Infinity/)
  })
  it.each([
    [x, 0.147163522342, 0.877225247739],
    [[1, 1, 1, 1, 1, 2, 3, 6], 0.33864882011084, 0.00740110030426],
    [Array.from({ length: 120 }, (_, i) => i + 1), 0.0604023497798, 0.3498323260667],
    [Array.from({ length: 320 }, (_, i) => Math.log(i + 1)), 0.153439028582, 3.42695898207e-20],
  ])('估计正态参数时 D 与近似 p 值匹配 R nortest::lillie.test 样例 %#', (values, d, p) => {
    const test = new OneSampleKSTest(values)
    expect(test.d).toBeCloseTo(d, 9)
    expect(test.p / p).toBeCloseTo(1, 7)
    expect(test.rejected).toBe(test.d > test.decide)
  })
  it('样本数不足、标准误为零或没有变异时不生成误导性的检验结果', () => {
    expect(() => new OneSampleTTest([1], 0)).toThrow()
    expect(() => new OneSampleTTest([1, 1, 1], 0)).toThrow()
    expect(() => new PeerSampleTTest(x, x)).toThrow()
    expect(() => new TwoSampleTTest([1, 1], [2, 2])).toThrow()
    expect(() => new WelchTTest([1], [2, 3])).toThrow()
    expect(() => new PearsonCorrTest([1, 1, 1], [3, 4, 5])).toThrow()
    expect(() => new OneSampleKSTest([4, 4, 4, 4, 4])).toThrow()
    expect(() => new OneSampleKSTest([1])).toThrow()
  })
  it('常量列没有定义偏度或峰度，对称样本的偏度为零', () => {
    expect(() => new SkewnessTest([4, 4, 4, 4])).toThrow()
    expect(() => new KurtosisTest([4, 4, 4, 4])).toThrow()
    expect(new SkewnessTest([1, 2, 3, 4, 5]).p).toBe(1)
    expect(new KurtosisTest([1, 2, 3, 4, 5]).kurtosis).toBeCloseTo(-1.3, 8)
  })
  it('完全相关的区间不出现 NaN，三对数据不给出 Fisher 区间', () => {
    expect(new PearsonCorrTest(x, x).ci).toEqual([1, 1])
    expect(
      new PearsonCorrTest(
        x,
        x.map((a) => -a),
      ).ci,
    ).toEqual([-1, -1])
    expect(new PearsonCorrTest([1, 2, 3], [2, 1, 3]).ci).toBeUndefined()
  })
})

it('小数常量列的标准差精确为零，不能当作有显著相关或可检验正态性的变量', () => {
  const scores = Array.from({ length: 6 }, () => 0.1)
  expect(mean(scores)).toBe(0.1)
  expect(std(scores)).toBe(0)
  expect(() => new PearsonCorrTest(scores, scores)).toThrow('变异')
  expect(() => new OneSampleKSTest(scores)).toThrow('变异')
  expect(() => new KurtosisTest(scores)).toThrow('变异')
})
