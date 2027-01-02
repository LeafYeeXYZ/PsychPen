import { efa, omegaTotal, possibleFactors } from 'psychpen/factors'
import { describe, expect, it } from 'vite-plus/test'

import { exploratory, omega, type FactorInput } from '../src/core/factors'
import { extract } from '../src/core/factors/extract'
import { correlation, dot } from '../src/core/matrix'
import { bivariate, cells, polyMatrix } from '../src/core/ordinal'
import { normalSampler } from '../src/core/random'
import { numericRows } from './datasets'

describe('原生因子分析与 Omega', () => {
  it('RMSR 沿用相关矩阵输入的分母，并可换算为不重复题对的均方根', () => {
    const rows = numericRows(
      'HS1939',
      Array.from({ length: 9 }, (_, i) => 'x' + (i + 1)),
    )
    const columns = rows[0].map((_, i) => rows.map((row) => row[i]))
    const { fit, loadings } = efa(columns, { factors: 2, iterations: 10, rotation: 'none' })
    const r = correlation(columns)
    const residuals = r.flatMap((row, i) =>
      row.slice(0, i).map((value, j) => value - dot(loadings[i], loadings[j])),
    )
    const rms = Math.hypot(...residuals) / Math.sqrt(residuals.length)
    expect(residuals).toHaveLength(36)
    expect(fit[0][7] * Math.SQRT2).toBeCloseTo(rms, 14)
  })
  it('允许的因子数满足模型自由度约束', () => {
    expect(possibleFactors(2)).toEqual([])
    expect(possibleFactors(3)).toEqual([1])
    expect(possibleFactors(6)).toEqual([1, 2, 3])
  })
  it('总 ω 拒绝两题和负自由度模型，允许零自由度的单因子模型自动反向', () => {
    const items = [
      [1, 2, 3, 4, 5, 6],
      [1, 3, 4, 2, 5, 6],
      [6, 5, 3, 4, 2, 1],
    ]
    for (const estimate of [omega, omegaTotal]) {
      expect(() => estimate(items.slice(0, 2))).toThrow(RangeError)
      expect(() => estimate(items, 2)).toThrow(RangeError)
      expect(() => estimate(items, 1.5)).toThrow(RangeError)
      expect(estimate(items)).toMatchObject({ k: 1, keys: [1, 1, -1], underidentified: false })
    }
  })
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
})

function bfi(names: string[]) {
  const rows = numericRows('bfi', names)
  // Reverse E3 and E4 to align their direction with E1 and E2.
  return names.map((key, j) =>
    Float64Array.from(rows, (r) => (key === 'E3' || key === 'E4' ? 7 - r[j] : r[j])),
  )
}
const columns = bfi(['N1', 'N2', 'N3', 'N4', 'E1', 'E2', 'E3', 'E4'])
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

// Independently solved at 100 and 150 digits using benchmarks/precision/multifactor.py.
const singleFactor = {
  ml: [
    0.8099101427192014, 0.8091000602117003, 0.6991600760662338, 0.5670157365491445,
    0.125113069881786, 0.31767769884883457, 0.13109391663581874, 0.2559773659944182,
  ],
  minres: [
    0.6409279505887657, 0.6505790590560768, 0.629589794215463, 0.6638517704612746,
    0.332330071562652, 0.5315879635219871, 0.3004527247156302, 0.4620337260050688,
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
  const reversed = columns.map((col, i) => (i === 1 ? col.map((v) => 7 - v) : col))
  const expected = 0.7628247071923147
  expect(omega(columns, 1).value).toBeCloseTo(expected, 14)
  const result = omega(reversed, 1)
  expect(result.value).toBeCloseTo(expected, 14)
  expect(result.keys).toEqual([1, -1, 1, 1, 1, 1, 1, 1])
})
it.each(['ml', 'minres'] as const)('单因子 %s 的独特性触及下界时保留约束解', (method) => {
  // The unconstrained communality of the first item would be 0.7² / 0.45 > 1.
  const r = [
    [1, 0.7, 0.7],
    [0.7, 1, 0.45],
    [0.7, 0.45, 1],
  ]
  expect(extract(r, 1, method)).toEqual(extract(r, 1, method, 'auxiliary'))
})

// Principal axis and MINRES share this interior solution, checked at 100 and 150 digits.
const twoFactorH = [
  0.6616684684304313, 0.6395890868234276, 0.5297538792566543, 0.39380577642139664,
  0.38681771391946923, 0.5620134099448078, 0.2855393888817391, 0.5064801917080456,
]
function checkEstimates(actual: number[], reference: number[]) {
  expect(actual).toHaveLength(reference.length)
  reference.forEach((v, i) => {
    expect(Math.abs(actual[i] - v) / Math.max(1, Math.abs(v))).toBeLessThanOrEqual(1e-12)
    if (v > 0 && v < 1e-8) expect(Math.abs(actual[i] / v - 1)).toBeLessThanOrEqual(1e-12)
  })
}
it.each([
  ['none', 0.6766596106233261, -0.4514423991845692, 0.0, 2.5498331268171985],
  ['varimax', 0.8130780393467409, 0.02392844254210632, 0.0, 2.1693860017268434],
  ['promax', 0.8371037535053962, -0.10119993868034396, 0.2910685325573346, 2.1790111544263846],
  ['oblimin', 0.8226689016164929, -0.041519745302656466, 0.24650204786014526, 2.124180380940245],
  ['geominQ', 0.8197242448431921, -0.031090568706167842, 0.22063344787016595, 2.124523931787172],
] as const)('双因子 %s 的载荷、因子相关和解释方差符合高精度解', (rotation, x, y, rho, v) => {
  for (const extraction of ['minres', 'pa'] as const) {
    const fit = exploratory({
      ...options,
      extraction,
      rotation,
      requested: 2,
      iterations: 10,
      compare: [],
    })
    checkEstimates(
      fit.items.map((row) => row[1]),
      twoFactorH,
    )
    checkEstimates(fit.items[0].slice(3), [x, y])
    checkEstimates(fit.structure[0], [x + y * rho, y + x * rho])
    checkEstimates([fit.phi[0][1], fit.variance[0][0]], [rho, v])
    checkEstimates(
      fit.fit[0],
      [
        2.0, 326.5580074433769, 13.0, 6.53903290371574e-62, 0.0952949410126143, 0.9533931651735355,
        0.8995653332938488, 0.023958545232916652,
      ],
    )
  }
})
it('三因子 ML 和 Geomin Q 在斜交旋转后保留共同度', () => {
  const fit = exploratory({
    ...options,
    columns: bfi(['N1', 'N2', 'N3', 'C1', 'C2', 'C3', 'E1', 'E2', 'E4']),
    extraction: 'ml',
    rotation: 'geominQ',
    requested: 3,
    iterations: 10,
    compare: [],
  })
  checkEstimates(
    fit.items.map((row) => row[1]),
    [
      0.714382113855675, 0.710762069459096, 0.4333042078630116, 0.3712632911404365,
      0.5015352698306339, 0.25751940438087406, 0.412603198188718, 0.5832591013146775,
      0.47855734851489534,
    ],
  )
  checkEstimates(
    fit.items[0].slice(3),
    [0.8477885838712179, -0.021847716518687794, -0.019902894870387208],
  )
  checkEstimates(
    [fit.phi[0][1], fit.phi[0][2], fit.phi[1][2]],
    [0.2123530825561204, -0.08117634987022301, -0.12620393006751693],
  )
  checkEstimates(
    fit.fit[0],
    [
      3.0, 23.12347952647285, 12.0, 0.026695744808240194, 0.018677873113408437, 0.9981293498957694,
      0.9943837872512191, 0.005599147903078167,
    ],
  )
})
function walsh(i: number, j: number) {
  let v = 1
  for (let bits = i & j; bits; bits &= bits - 1) v = -v
  return v
}
it('五因子模型完全拟合时，样本量不会放大 χ² 的舍入误差', () => {
  // Orthogonal Walsh columns separate five factors from twenty item errors.
  const exact = Array.from({ length: 20 }, (_, j) =>
    Float64Array.from(
      { length: 2048 },
      (_row, i) => (j + 3) * walsh(i, 1 + Math.floor(j / 4)) + 7 * walsh(i, j + 6),
    ),
  )
  const fit = exploratory({
    ...options,
    columns: exact,
    requested: 5,
    rotation: 'varimax',
    iterations: 10,
    compare: [],
  })
  const [, chi, df, p] = fit.fit[0]
  expect(df).toBe(100)
  expect(p).toBe(1)
  expect(chi).toBeGreaterThanOrEqual(0)
  expect(chi).toBeLessThanOrEqual(1e-12)
  checkEstimates(
    fit.items.map((row) => row[1]),
    exact.map((_, j) => (j + 3) ** 2 / ((j + 3) ** 2 + 49)),
  )
})

it.each(['ml', 'minres'] as const)('多因子 %s 在独特性下界保留约束解', (method) => {
  const r = [
    [1, 0.7, 0.7, 0, 0, 0],
    [0.7, 1, 0.45, 0, 0, 0],
    [0.7, 0.45, 1, 0, 0, 0],
    [0, 0, 0, 1, 0.4, 0.4],
    [0, 0, 0, 0.4, 1, 0.4],
    [0, 0, 0, 0.4, 0.4, 1],
  ]
  expect(extract(r, 2, method)).toEqual(extract(r, 2, method, 'auxiliary'))
})

it('固定种子复现公因子平行分析与模型比较，原始数据不变', () => {
  const original = columns.map((x) => x.slice())
  const a = exploratory(options),
    b = exploratory({ ...options, rotation: 'promax' })
  expect(a.suggested).toBe(3)
  expect(a.spectrum).toEqual(b.spectrum)
  checkEstimates(
    a.spectrum.slice(0, 3).map((row) => row[1]),
    [2.3679002752345077, 1.171654262028202, 0.10146382130849206],
  )
  expect(a.fit).toEqual(b.fit)
  expect(a.fit.map((row) => row[0])).toEqual([1, 2, 3])
  expect(columns).toEqual(original)
  expect(omega(columns).value).toBeCloseTo(0.84617226, 5)
  expect(omega(columns.slice(0, 5)).k).toBe(2)
  expect(omega(columns.slice(0, 4)).k).toBe(1)
  const reversed = columns.map((x, i) => (i === 2 ? x.map((v) => 7 - v) : x))
  const score = omega(reversed, 2)
  expect(score.value).toBeCloseTo(0.83010885, 5)
  expect(score.keys).toEqual([1, 1, -1, 1, 1, 1, 1, 1])
})
it.each(['pa', 'ml', 'minres'] as const)('有序题等价重编码及斜交共同度 %s', (extraction) => {
  const a = exploratory({
    ...options,
    extraction,
    ordinal: true,
    requested: 2,
    rotation: 'geominQ',
    iterations: 10,
  })
  const b = exploratory({
    ...options,
    extraction,
    ordinal: true,
    requested: 2,
    rotation: 'varimax',
    iterations: 10,
    columns: columns.map((col) => col.map((x) => x * x + 23)),
  })
  checkEstimates([a.chi], [8352.78356089322])
  if (extraction === 'ml') {
    checkEstimates(
      a.items[0].slice(1),
      [0.7643273801664305, 0.23567261983356952, 0.8803987715161937, -0.029630044265086607],
    )
    checkEstimates([a.phi[0][1]], [0.2233466711798259])
  }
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
