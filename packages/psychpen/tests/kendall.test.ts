import { expect, it } from 'vite-plus/test'

import { kendall } from '../src/correlation'

it('matches the permutation distribution of all inversion scores for six ranks', () => {
  const x = [1, 2, 3, 4, 5, 6]
  const permutations = new Map<number, number[]>()
  const counts = Array<number>(16).fill(0)
  function visit(row: number[], inversions: number) {
    if (row.length === x.length) {
      counts[inversions]++
      permutations.set(inversions, row)
      return
    }
    for (const v of x)
      if (!row.includes(v)) visit([...row, v], inversions + row.filter((i) => i > v).length)
  }
  visit([], 0)
  for (const [i, y] of permutations) {
    const distance = Math.abs(15 - 2 * i)
    const tail = counts.reduce(
      (total, m, j) => total + (Math.abs(15 - 2 * j) >= distance ? m : 0),
      0,
    )
    expect(kendall(x, y)).toEqual({ tau: (15 - 2 * i) / 15, p: tail / 720, exact: true })
  }
})

it('handles ties in either column and pairs tied in both', () => {
  const x = [3, 1, 1, 2, 5, 5, 2],
    y = [1, 2, 2, 5, 4, 4, 3]
  const result = kendall(x, y)
  expect(result.exact).toBe(false)
  expect(result.tau).toBeCloseTo(6 / Math.sqrt(18 * 19), 14)
  expect(result.p).toBeCloseTo(0.34047184539281089, 14)
  expect(kendall(y, x)).toEqual(result)
  expect(kendall(x, x)).toMatchObject({ tau: 1, exact: false })
})

it('keeps small probabilities and switches to normal inference at 50 pairs', () => {
  const x = Array.from({ length: 49 }, (_, i) => i + 1)
  const result = kendall(x, x)
  expect(result.exact).toBe(true)
  expect(result.p / (2 / x.reduce((a, b) => a * b))).toBeCloseTo(1, 14)
  x.push(50)
  const large = kendall(x, [...x.slice(3), 1, 2, 3])
  expect(large.exact).toBe(false)
  expect(large.p / 3.0691805191511421e-15).toBeCloseTo(1, 12)
  expect(kendall([0, 1], [1, 0])).toEqual({ tau: -1, p: 1, exact: true })
})

it('requires equal-length finite columns with variation', () => {
  for (const x of [[1], [1, 1], [1, 2, 3], [1, NaN], [Infinity, 1]])
    expect(() => kendall(x, [1, 2])).toThrow()
})
