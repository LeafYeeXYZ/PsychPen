import { efa } from 'psychpen/factors'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { mixedMatrixPlan } from '../src/core/factors/mixed.ts'
import { resampledMatrix } from '../src/core/factors/sample.ts'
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
  const settings = {
    ordinalItems: [3, 1],
    factors: 1,
    iterations: 10,
    scores: 'regression' as const,
  }
  const fit = efa(sample.columns, settings)
  check(fit.correlationMatrix)
  const recoded = sample.columns.map((values, j) =>
    settings.ordinalItems.includes(j) ? values.map((v) => v ** 3) : values,
  )
  expect(efa(recoded, settings)).toEqual(fit)
  const [x, binary, y, ordinal] = columns
  check(
    resampledMatrix(
      [x.map((v) => v + 1e14), binary, y.map((v) => v * 1e-200), ordinal.map((v) => v ** 3)],
      false,
      [1, 3],
    ),
  )
})

it('keeps sparse polychoric pairs consistent across item reversals and mixed matrices', () => {
  const pairs = sample.sparse.counts.flatMap((row, i) =>
    row.flatMap((count, j) => Array.from({ length: count }, () => [i, j])),
  )
  const z = pairs.map((_, i) => i % 2)
  const w = pairs.map((_, i) => Math.floor(i / 2) % 2)
  const continuous = pairs.map((_, i) => Math.cos(i))
  const settings = { iterations: 10, factors: 1, rotation: 'none' as const }
  let chi: number | undefined
  for (const sx of [1, -1])
    for (const sy of [1, -1]) {
      const x = pairs.map(([a]) => sx * a)
      const y = pairs.map(([, b]) => sy * b)
      const ordered = efa([x, y, z, w], { ...settings, ordinal: true })
      const mixed = efa([continuous, y, x, z, w], { ...settings, ordinalItems: [1, 2, 3, 4] })
      const expected = sx * sy * sample.sparse.correlation
      expect(Math.abs(ordered.correlationMatrix[0][1] - expected)).toBeLessThanOrEqual(1e-12)
      expect(Math.abs(mixed.correlationMatrix[1][2] - expected)).toBeLessThanOrEqual(1e-12)
      chi ??= ordered.chi
      expect(Math.abs(ordered.chi - chi)).toBeLessThanOrEqual(1e-12)
    }
})

it('preserves mixed correlations across out-of-order replies, retries and a serial fallback', () => {
  const expected = resampledMatrix(columns, false, [1, 3])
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
  expect(resampledMatrix(columns, false, [1, 3])).toEqual(expected)
})

it('rejects invalid ordinal indices, constant items and separated pairs', () => {
  for (const invalid of [[], [0, 1, 2, 3], [3, 3], [-1], [1.5], [4], [NaN]])
    expect(() => efa(sample.columns, { ordinalItems: invalid })).toThrow(RangeError)
  const allOrdered = sample.columns.map((values) => values.map((v) => Math.floor(v / 2)))
  expect(() => efa(allOrdered, { ordinal: true, ordinalItems: [1] })).toThrow(RangeError)
  const [x, binary, y] = columns
  expect(() => efa(sample.columns, { ordinalItems: [0] })).toThrow()
  expect(() => resampledMatrix([x, binary, new Float64Array(x.length)], false, [1])).toThrow()
  expect(() => resampledMatrix([x, binary, binary], false, [1, 2])).toThrow()
  expect(() => resampledMatrix([x, binary, y.map((_, i) => i)], false, [1])).toThrow()
})
