import { readFileSync } from 'node:fs'

import { describe, expect, it, vi } from 'vite-plus/test'

import { exploratory, omega, type FactorInput } from '../packages/psychpen/src/core/factors'
import { extract } from '../packages/psychpen/src/core/factors/extract'
import { correlation, dot } from '../packages/psychpen/src/core/matrix'
import { bivariate, cells, polyMatrix } from '../packages/psychpen/src/core/ordinal'
import { normalSampler } from '../packages/psychpen/src/core/random'
import { efaReport, possibleFactors } from '../src/lib/calculates/efaReport'
import { homoReliabilityReport } from '../src/lib/calculates/reliabilityReports'
import { rankData } from './fixtures/rankData'

vi.mock(import('../src/lib/calculates/runFactors'), () => import('./fixtures/factors'))
const signal = new AbortController().signal

describe('原生因子分析与 Omega', () => {
  it('批量与单个抽样跨过 MT 状态边界时延续 R 的正态序列', () => {
    // R 4.6: set.seed(2026), rnorm(626)[c(1,311:314,623:626)]
    const reference = [
      0.5205890729185229, -1.9697868211042429, -0.3801077489736818, 1.1577735440623282,
      1.3896346541629399, -1.6625856514971258, 0.3900457808419357, 0.44136568240968105,
      1.2839659243421113,
    ]
    const rng = normalSampler(2026)
    const values = new Float64Array(626)
    rng.fill(values.subarray(0, 311))
    values[311] = rng.draw()
    rng.fill(values.subarray(312, 625))
    values[625] = rng.draw()
    const scalar = normalSampler(2026)
    expect(Array.from(values)).toEqual(Array.from(values, () => scalar.draw()))
    for (const [j, i] of [0, 310, 311, 312, 313, 622, 623, 624, 625].entries())
      expect(values[i]).toBeCloseTo(reference[j], 14)
  })
  it('逐列缩放到平方和溢出或下溢时，题目相关矩阵保持不变', () => {
    const x = [-3, -1, 0, 1, 2, 4],
      y = [0, -2, 1, -1, 2, 3]
    const r = correlation([x, y])[0][1]
    for (const factor of [1e-200, 1e200]) {
      const scaled = correlation([Float64Array.from(x, (v) => v * factor), y])
      expect(scaled[1][0]).toBeCloseTo(r, 14)
      expect(scaled[0][1]).toBe(scaled[1][0])
    }
  })
  it('限制 EFA 的自由度，防止空类别和重复题', async () => {
    expect(possibleFactors(3)).toEqual([1])
    expect(possibleFactors(6)).toEqual([1, 2, 3])
    const options = {
      variables: ['a', 'b', 'c'],
      extraction: 'ml' as const,
      rotation: 'none' as const,
      seed: 1,
      iterations: 10,
      ordinal: false,
    }
    await expect(efaReport(rankData, { ...options, factors: 2 }, signal)).rejects.toThrow('自由度')
    await expect(
      efaReport(rankData, { ...options, variables: ['a', 'a', 'c'] }, signal),
    ).rejects.toThrow('重复')
  })
  it('Omega 按整行输入题目矩阵', async () => {
    const items = Array.from({ length: 150 }, (_, i) => {
      const f = Math.sin(i * 0.37)
      return {
        a: f + Math.cos(i * 0.57),
        b: f + Math.sin(i * 0.67),
        c: f + Math.cos(i * 0.83),
        d: f + Math.sin(i * 0.91),
      }
    })
    const result = await homoReliabilityReport(
      items,
      { variables: ['a', 'b', 'c', 'd'], calculateOmega: true, manualNFactors: 1 },
      signal,
    )
    expect(result).toMatch(/150 \| <i>\.\d+<\/i> \| <i>\.(79|80|81)\d<\/i>/)
  })
  const variables = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']
  let state = 21
  function noise() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296 - 0.5
  }
  const sample = Array.from({ length: 480 }, (_, i) => {
    const x = noise(),
      z = noise(),
      a = 0.85 * x + 0.25 * z + noise(),
      b = 0.5 * a + 0.45 * x + noise(),
      y = 0.6 * b + 0.5 * a - 0.3 * x + noise()
    const items = Object.fromEntries(variables.map((v, j) => [v, (j < 3 ? a : b) + noise()]))
    return { x, y, z, a, b, g: i % 2, ...items }
  })
  it('EFA 提取、旋转、模型比较与多分相关均可运行', async () => {
    const options = {
      variables,
      ordinal: false,
      extraction: 'ml' as const,
      rotation: 'geominQ' as const,
      factors: 2,
      compare: [1],
      iterations: 25,
      seed: 42,
    }
    const first = await efaReport(sample, options, signal)
    expect(first.chart.series[0].data).toHaveLength(6)
    expect(first.report).toContain('结构矩阵')
    expect(first.report).toContain('因子相关')
    expect(first.report).not.toMatch(/NaN|undefined/)
    const ordered = sample.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [
          k,
          Number(v > -0.25) + Number(v > 0) + Number(v > 0.25),
        ]),
      ),
    )
    const fit = await efaReport(
      ordered,
      { ...options, ordinal: true, extraction: 'minres' },
      signal,
    )
    expect(fit.report).toContain('多分相关')
    expect(fit.chart.series[1].data).toHaveLength(6)
  })
})

const rows = readFileSync('public/practice.csv', 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(',').slice(16).map(Number))
const columns = rows[0].map((_, j) => Float64Array.from(rows, (r) => r[j]))
const options: FactorInput = {
  columns,
  ordinal: false,
  requested: 0,
  compare: [1, 2, 2],
  extraction: 'minres',
  rotation: 'oblimin',
  iterations: 40,
  seed: 2026,
}

// 由原始题目整数交叉积以 70 位十进制精度求解。ML 同时估计载荷和独特性，
// MINRES 最小化非对角残差平方和，再由共同度计算 ω。
const singleFactor = {
  ml: [
    0.6807180469767697, 0.6941498172872529, 0.7099487667587021, 0.6918650620764407,
    0.35192410714931327, 0.4206524375704399, 0.2934807332630838, 0.28323388230593216,
  ],
  minres: [
    0.5963536998670047, 0.5610027629250302, 0.5995810235603962, 0.5459458946262503,
    0.5424754988331353, 0.6056960396757285, 0.48682157860857905, 0.4652624329070588,
  ],
}
it.each(['ml', 'minres'] as const)('单因子 %s 的载荷、共同度和独特性符合高精度解', (extraction) => {
  const fit = exploratory({ ...options, requested: 1, compare: [], iterations: 10, extraction })
  for (const [i, loading] of singleFactor[extraction].entries()) {
    const [, h, u, l] = fit.items[i]
    expect(l).toBeCloseTo(loading, 14)
    expect(h).toBeCloseTo(loading ** 2, 14)
    expect(u).toBeCloseTo(1 - loading ** 2, 14)
  }
})
it('单因子 ω 与高精度解一致，反向题不改变信度', () => {
  const reversed = columns.map((col, i) => (i === 1 ? col.map((v) => 6 - v) : col))
  const expected = 0.7773285393131731
  expect(omega(columns, 1).value).toBeCloseTo(expected, 14)
  const result = omega(reversed, 1)
  expect(result.value).toBeCloseTo(expected, 14)
  expect(result.keys).toEqual([1, -1, 1, 1, 1, 1, 1, 1])
})
it.each(['ml', 'minres'] as const)('单因子 %s 的独特性触及下界时保留约束解', (method) => {
  // 三题的无约束解要求第一题的共同度为 0.7² / 0.45 > 1。
  const r = [
    [1, 0.7, 0.7],
    [0.7, 1, 0.45],
    [0.7, 0.45, 1],
  ]
  expect(extract(r, 1, method)).toEqual(extract(r, 1, method, 'auxiliary'))
})

it('固定种子复现公因子平行分析与模型比较，原始数据不变', () => {
  const original = columns.map((x) => x.slice())
  const a = exploratory(options),
    b = exploratory({ ...options, rotation: 'promax' })
  expect(a.suggested).toBe(2)
  expect(a.spectrum).toEqual(b.spectrum)
  expect(a.fit).toEqual(b.fit)
  expect(a.fit.map((row) => row[0])).toEqual([1, 2])
  expect(columns).toEqual(original)
  expect(omega(columns).value).toBeCloseTo(0.8628471, 5)
  expect(omega(columns.slice(0, 5)).k).toBe(2)
  expect(omega(columns.slice(0, 4)).k).toBe(1)
  const reversed = columns.map((x, i) => (i === 2 ? x.map((v) => 6 - v) : x))
  const score = omega(reversed, 2)
  expect(score.value).toBeCloseTo(0.8424956, 5)
  expect(score.keys).toEqual([1, 1, -1, 1, 1, 1, 1, 1])
})
it.each(['pa', 'ml', 'minres'] as const)('有序题等价重编码及斜交共同度 %s', (extraction) => {
  const a = exploratory({
    ...options,
    extraction,
    ordinal: true,
    rotation: 'geominQ',
    iterations: 10,
  })
  const b = exploratory({
    ...options,
    extraction,
    ordinal: true,
    rotation: 'varimax',
    iterations: 10,
    columns: columns.map((col) => col.map((x) => x * x + 23)),
  })
  expect(a.chi).toBeCloseTo(710.5655344, 5)
  expect(a.fit).toEqual(b.fit)
  a.items.forEach((item, i) => expect(dot(item.slice(3), a.structure[i])).toBeCloseTo(item[1], 10))
  expect(a.variance.reduce((s, v) => s + v[0], 0)).toBeCloseTo(
    a.items.reduce((s, v) => s + v[1], 0),
    10,
  )
})
it('多分相关处置极端相关和稀疏类别，概率与导数满足边际和约束', () => {
  for (const rho of [-0.999999, -0.42, 0, 0.73, 0.999999]) {
    expect(bivariate(0, 0, rho)).toBeCloseTo(0.25 + Math.asin(rho) / (2 * Math.PI), 12)
    const { table, derivative } = cells([-0.8, 1.3], [0, 2], rho)
    expect(table.flat().reduce((s, v) => s + v, 0)).toBeCloseTo(1, 12)
    for (const row of derivative) expect(row.reduce((s, v) => s + v, 0)).toBeCloseTo(0, 12)
  }
  expect(() =>
    polyMatrix([
      [1, 2, 3, 4, 5],
      [1, 1, 1, 1, 2],
    ]),
  ).toThrow('稀疏')
  expect(() => exploratory({ ...options, columns: [...columns, columns[0]] })).toThrow('非正定')
})
