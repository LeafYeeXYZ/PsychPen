import { AlphaReliability, CorrReliability, HalfReliability } from 'psychpen/reliability'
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
