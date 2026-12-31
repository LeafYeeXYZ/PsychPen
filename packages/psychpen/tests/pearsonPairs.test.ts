import { PearsonCorrTest, pearsonSample } from 'psychpen/correlation'
import { expect, it, vi } from 'vite-plus/test'

it('retains the order and inference of individual Pearson tests for a large matrix', () => {
  const data = Array.from({ length: 21 }, (_, j) =>
    Array.from({ length: 1537 }, (_v, i) => Math.sin(i * (j + 1)) + (j === 2 ? 1e12 : 0)),
  )
  data[0] = data[0].map((x) => x * 1e200)
  data[1] = data[1].map((x) => x * 1e-200)
  const samples = data.map(pearsonSample)
  const pairs = [...PearsonCorrTest.pairs(data, 0.01)]
  let k = 0
  for (let i = 0; i < data.length; i++)
    for (let j = i + 1; j < data.length; j++) {
      const { r, r2, t, p, df, ci } = new PearsonCorrTest(samples[i], samples[j], 0.01)
      expect(pairs[k++]).toEqual({ i, j, r, r2, t, p, df, ci })
    }
  expect(pairs).toHaveLength(k)
  vi.stubGlobal('WebAssembly', undefined)
  try {
    expect([...PearsonCorrTest.pairs(data, 0.01)]).toEqual(pairs)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('validates complete columns before computing the matrix', () => {
  expect(() => [
    ...PearsonCorrTest.pairs([
      [1, 2, 3],
      [1, 2, 3, 4],
    ]),
  ]).toThrow()
  expect(() => [
    ...PearsonCorrTest.pairs([
      [1, 2, 3],
      [1, 1, 1],
    ]),
  ]).toThrow()
  expect(
    [
      ...PearsonCorrTest.pairs([
        [1, 2, 3],
        [1, 2, 3],
      ]),
    ][0].ci,
  ).toBeUndefined()
})
