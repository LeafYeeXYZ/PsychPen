import {
  AlphaReliability,
  CorrReliability,
  HalfReliability,
  cronbachAlpha,
  itemAnalysis,
} from 'psychpen/reliability'
import { expect, it } from 'vite-plus/test'

it('按数值组序报告重测相关、决定系数及分半信度', () => {
  const x = [1, 3, 4, 7, 8, 11, 13, 16]
  const y = [2, 2, 5, 9, 5, 14, 10, 17]
  const z = [3, 1, 7, 8, 6, 17, 8, 12]
  const w = [5, 1, 2, 9, 7, 5, 8, 13]
  const group = [10, 10, 10, 10, 2, 2, 2, 2]
  const paired = new CorrReliability(x, y, group)
  const halves = new HalfReliability([x, z], [y, w], group)
  expect(paired.group).toEqual([2, 10])
  expect(halves.group).toEqual([2, 10])
  // Exact squared correlations from centered cross-products.
  const squared = [968 / 1377, 2209 / 2475]
  const split = [Math.sqrt(529 / 825), Math.sqrt(32041 / 44411)]
  for (const i of [0, 1]) {
    expect(paired.r[i]).toBeCloseTo(Math.sqrt(squared[i]), 12)
    expect(paired.r2[i]).toBeCloseTo(squared[i], 12)
    expect(halves.r[i]).toBeCloseTo((2 * split[i]) / (1 + split[i]), 12)
  }
})

it('数值退化时避免返回空结果、NaN 和无穷大', () => {
  expect(() => new CorrReliability([1, 2], [2, 1], [1, 2])).toThrow('两对')
  expect(() => new CorrReliability([1, 2, 3], [0.1, 0.1, 0.1])).toThrow('变异')
  expect(() => new HalfReliability([1, 2], [3, 2])).toThrow('负相关')
  expect(
    () =>
      new AlphaReliability([
        [1, 2],
        [2, 1],
      ]),
  ).toThrow('总分')
  expect(() => new AlphaReliability([[], []], [])).toThrow('两个')
})

it('小数总分在高低分界并列时，区分度不随首行和计分单位变化', () => {
  const columns = [
    [1, 1.5, 2.1, 2.6, 4.2],
    [1.2, 1.6, 2.2, 4.2, 2.6],
  ]
  for (const unit of [1, 2 ** -700, 2 ** 700]) {
    for (let i = 0; i < 5; i++) {
      const items = columns.map((col) =>
        col
          .slice(i)
          .concat(col.slice(0, i))
          .map((v) => v * unit),
      )
      for (const reverse of [[], [0, 1]]) {
        const { details } = itemAnalysis(items, { lower: unit, upper: 5 * unit, reverse })
        // The two tied cases contribute half each: (3.4 − 1) / 4 and (3.4 − 1.2) / 4.
        expect(details[0].discrimination).toBeCloseTo(0.6, 14)
        expect(details[1].discrimination).toBeCloseTo(0.55, 14)
      }
    }
  }
  const separate = itemAnalysis([columns[0], columns[1].with(4, 2.6 + 1e-11)], {
    lower: 1,
    upper: 5,
  })
  expect(separate.details[0].discrimination).toBeCloseTo(0.8, 14)
})

it('反向计分或删题后，总分恒定时不以浮点残差计算信度', () => {
  const scores = [1.2, 2.3, 3.5, 4, 4.6]
  const keyed = scores.map((v) => 6 - v)
  const opts = { lower: 1, upper: 5, reverse: [1] }
  expect(() => itemAnalysis([scores, scores], opts)).toThrow('总分')
  expect(() => cronbachAlpha([scores, keyed])).toThrow('总分')
  const narrow = scores.map((v) => 1 + v * 1e-12)
  expect(() => itemAnalysis([narrow, narrow], opts)).toThrow('总分')
  const { details } = itemAnalysis([scores, keyed, [3, 1, 4, 1, 5]], { lower: 1, upper: 5 })
  expect(details[2].alphaIfDeleted).toBeNaN()
  expect(details[2].citc).toBeNaN()
})

it('保留真实负信度和小量尺上的微小总分差异', () => {
  for (const unit of [1, 2 ** -700, 2 ** 700]) {
    const x = [1, 2, 3, 4, 5].map((v) => v * unit)
    for (const delta of [0.5, 2 ** -35]) {
      const y = x.map((v) => (1 - delta) * v)
      const result = itemAnalysis([x, y], { lower: 0, upper: 5 * unit, reverse: [1] })
      const expected = 2 * (1 - (1 + (1 - delta) ** 2) / delta ** 2)
      expect(result.alpha / expected).toBeCloseTo(1, 14)
      expect(result.alpha).toBe(cronbachAlpha(result.scores))
      expect(result.totalSD / (unit * delta)).toBeCloseTo(Math.sqrt(2.5), 14)
    }
  }
})
