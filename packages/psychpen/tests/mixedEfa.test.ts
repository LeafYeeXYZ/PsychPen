import { afterEach, expect, it, vi } from 'vite-plus/test'

import { mixedMatrix, mixedMatrixPlan } from '../src/core/factors/mixed.ts'
import * as jobs from '../src/core/parallel/jobs.ts'
import { processor } from '../src/core/parallel/processor.ts'
import sample from './precision/mixedEfa.json'

const columns = sample.columns.map((v) => new Float64Array(v))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function check(matrix: number[][]) {
  expect(matrix).toHaveLength(sample.columns.length)
  for (const [i, row] of sample.correlation.entries()) {
    expect(matrix[i]).toHaveLength(row.length)
    for (const [j, value] of row.entries()) {
      expect(matrix[i][j]).toBe(matrix[j][i])
      expect(Math.abs(matrix[i][j] - value)).toBeLessThanOrEqual(1e-12)
    }
  }
}

it('matches the independent Pearson, polyserial and polychoric references in input order', () => {
  check(mixedMatrix(columns, [3, 1]))
  const [x, binary, y, ordinal] = columns
  check(
    mixedMatrix(
      [x.map((v) => v + 1e14), binary, y.map((v) => v * 1e-200), ordinal.map((v) => v ** 3)],
      [1, 3],
    ),
  )
})

it('preserves mixed correlations across out-of-order replies, retries and a serial fallback', () => {
  const expected = mixedMatrix(columns, [1, 3])
  vi.spyOn(jobs, 'threads').mockReturnValue(3)
  const plan = mixedMatrixPlan(columns, [1, 3])
  const first = plan.next()
  if (first.done) throw Error('Expected mixed pair jobs')
  const { model, next } = first.value
  const run = processor()
  const replies: (() => void)[] = []
  for (let task = next(); task; task = next()) {
    const { input, finish } = task
    const result = run(structuredClone({ model: replies.length ? undefined : model, input }))
    const drop = replies.length === 2
    replies.push(() => finish(drop ? null : result))
  }
  expect(replies).toHaveLength(5)
  for (const reply of replies.toReversed()) reply()
  expect(plan.next()).toEqual({ done: true, value: expected })
  vi.stubGlobal('WebAssembly', undefined)
  expect(mixedMatrix(columns, [1, 3])).toEqual(expected)
})

it('rejects invalid ordinal indices, constant items and separated pairs', () => {
  for (const invalid of [[], [0, 1, 2, 3], [3, 3], [-1], [1.5], [4], [NaN]])
    expect(() => mixedMatrix(columns, invalid)).toThrow(RangeError)
  const [x, binary, y] = columns
  expect(() => mixedMatrix(columns, [0])).toThrow()
  expect(() => mixedMatrix([x, binary, new Float64Array(x.length)], [1])).toThrow()
  expect(() => mixedMatrix([x, binary, binary], [1, 2])).toThrow()
  expect(() => mixedMatrix([x, binary, y.map((_, i) => i)], [1])).toThrow()
})
