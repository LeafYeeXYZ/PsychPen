import { efa, type FactorInput } from 'psychpen/factors'
import { expect, it } from 'vite-plus/test'

import { retention } from '../src/core/factors/retention'
import { eigen, identity } from '../src/core/matrix'
import { numericRows } from './datasets'

const names = ['N1', 'N2', 'N3', 'N4', 'E1', 'E2', 'E3', 'E4']
const rows = numericRows('bfi', names).slice(0, 150)
const items = names.map((_, i) => rows.map((row) => row[i]))
const options = { factors: 2, iterations: 10, seed: 910 }

// tests/precision/retention.py fits MINRES directly in loading coordinates.
it('MAP、EKC 与 Varimax VSS 符合 100 位和 150 位独立参考，保留原平行分析和斜交解', () => {
  const base = efa(items, options)
  const fit = efa(items, { ...options, retention: ['map', 'ekc', 'vss'], vssMax: 3 })
  expect(base.retention).toBeUndefined()
  expect(fit.loadings).toEqual(base.loadings)
  expect(fit.spectrum).toEqual(base.spectrum)
  expect(fit.suggested).toBe(base.suggested)
  if (!fit.retention) throw Error('Missing retention criteria')
  const { map, ekc, vss } = fit.retention
  if (!map || !ekc || !vss) throw Error('Missing MAP, EKC or VSS')
  expect([map.suggested, ekc.suggested, ...vss.suggested]).toEqual([2, 2, 2, 3])
  expect(vss.failed).toEqual([])
  expect(vss.values[0][1]).toBeNaN()
  const actual = [
    ...map.values,
    ...ekc.reference,
    vss.values[0][0],
    ...vss.values[1],
    ...vss.values[2],
  ]
  const expected = [
    0.12549464588973247, 0.1276653996957149, 0.06454857484086661, 0.10138099104143039,
    0.1625268832297339, 0.26038882489353415, 0.49798612195805353, 1, 1.515213548685034,
    1.1171130730963812, 1, 1, 1, 1, 1, 1, 0.5030973951728979, 0.7699516863579025,
    0.8668632029869434, 0.7224387190439442, 0.8670906138172259,
  ]
  expect(actual).toHaveLength(expected.length)
  expected.forEach((x, j) =>
    expect(Math.abs(actual[j] - x) / Math.max(1, x)).toBeLessThanOrEqual(1e-12),
  )
})

it('可仅比较 VSS，不足两个因子时不给复杂度 2 建议', () => {
  const result = efa(items, { ...options, retention: ['vss'], vssMax: 1 }).retention
  expect(result?.map).toBeUndefined()
  expect(result?.ekc).toBeUndefined()
  expect(result?.vss?.suggested).toEqual([1, null])
})

it('拒绝未知准则、无效上限和未启用 VSS 的上限', () => {
  for (const vssMax of [0, 1.1, 5, NaN]) {
    expect(() => efa(items, { ...options, retention: ['vss'], vssMax })).toThrow()
  }
  // @ts-expect-error JavaScript callers can pass an unknown rule.
  expect(() => efa(items, { ...options, retention: ['other'] })).toThrow()
  expect(() => efa(items, { ...options, retention: ['map', 'map'] })).toThrow()
  expect(() => efa(items, { ...options, vssMax: 1 })).toThrow()
})

const input: FactorInput = {
  columns: items.map((col) => Float64Array.from(col)),
  requested: 2,
  ordinal: false,
  compare: [],
  extraction: 'pa',
  rotation: 'varimax',
  iterations: 10,
  seed: 2026,
  retention: ['map', 'vss', 'ekc'],
}

it('独立题允许 MAP 与 EKC 建议零个因子，重根和未收敛的候选不参与比较', () => {
  const r = identity(5)
  const { map, ekc, vss } = retention(r, input, eigen(r))
  expect(map).toEqual({ suggested: 0, values: [0, NaN, NaN, NaN, NaN] })
  expect(ekc?.suggested).toBe(0)
  expect(vss?.failed).toEqual([1, 2])
  expect(vss?.suggested).toEqual([null, null])
})

it('剔除独立题的唯一成分后，零残余方差使 MAP 无定义', () => {
  const r = [
    [1, 0.3, 0.2, 0],
    [0.3, 1, 0.1, 0],
    [0.2, 0.1, 1, 0],
    [0, 0, 0, 1],
  ]
  const { map } = retention(r, input, eigen(r))
  expect(Number.isFinite(map?.values[1])).toBe(true)
  expect(map?.values.slice(2)).toEqual([NaN, NaN])
})

it('EKC 遇到首次未超过阈值的特征根即停止，即使后续特征根超过各自阈值', () => {
  const r = [
    [1, 0.5, 0, 0],
    [0.5, 1, 0, 0],
    [0, 0, 1, 0.5],
    [0, 0, 0.5, 1],
  ]
  const columns = input.columns.slice(0, 4).map((v) => v.slice(0, 40))
  const { ekc, map } = retention(r, { ...input, columns }, eigen(r))
  expect(ekc?.reference[0]).toBeGreaterThan(1.5)
  expect(ekc?.reference[1]).toBeLessThan(1.5)
  expect(ekc?.suggested).toBe(0)
  expect(map?.values[1]).toBeNaN()
  expect(map?.values[2]).toBeCloseTo(1 / 3, 14)
})
