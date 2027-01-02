import { tx } from '../../locale.ts'
import { columns } from '../../validation.ts'
import { corr } from '../base.ts'
import { t2p, z2p } from '../distribution/index.ts'
import { cholesky, symmetric } from '../matrix.ts'
import { squareUnit } from '../moments.ts'

// Close to collinearity, subtracting correlations or their products after
// rounding can lose most of the precision of the difference and its variance.
const one = 1n << 160n
const square = one * one
const value = (x: bigint) => Number(x) / Number(one)
const fixed = (x: number) => BigInt(Math.trunc(x * Number(one)))

function refine(data: number[][]) {
  const n = data[0].length
  const scales = data.map((x) => squareUnit([x]))
  const sums = data.map(() => 0n)
  const gram = data.map(() => data.map(() => 0n))
  const row = data.map(() => 0n)
  for (let t = 0; t < n; t++) {
    for (let i = 0; i < data.length; i++) {
      row[i] = fixed(data[i][t] / scales[i])
      sums[i] += row[i]
      for (let j = 0; j <= i; j++) gram[i][j] += row[i] * row[j]
    }
  }
  for (let i = 0; i < data.length; i++)
    for (let j = 0; j <= i; j++)
      gram[i][j] = gram[j][i] = BigInt(n) * gram[i][j] - sums[i] * sums[j]

  // Fraction-free elimination checks the same relative pivot tolerance as
  // Cholesky, including exact dependencies masked by an earlier small pivot.
  const reduced = gram.map((values) => values.slice())
  let previous = 1n
  for (let i = 0; i < data.length; i++) {
    const pivot = reduced[i][i]
    if (pivot * 10n ** 14n <= previous * gram[i][i]) return
    for (let j = i + 1; j < data.length; j++)
      for (let k = i + 1; k < data.length; k++)
        reduced[j][k] = (reduced[j][k] * pivot - reduced[j][i] * reduced[i][k]) / previous
    previous = pivot
  }

  return (i: number, j: number) => {
    const xy = gram[i][j]
    const q = (xy * xy * square) / (gram[i][i] * gram[j][j])
    if (!q) return 0n
    // Two Newton steps extend a double-precision square root past 160 bits.
    let root = BigInt(Math.floor(Math.sqrt(Number(q))))
    for (let t = 0; t < 2; t++) root = (root + q / root) / 2n
    return xy < 0n ? -root : root
  }
}

/**
 * Compare two Pearson correlations in one sample, accounting for their dependence.
 * The two-sided tests assume independent observations from a multivariate normal population.
 *
 * 比较同一样本中的两个 Pearson 相关系数，计入二者的依赖关系。
 * 双侧检验假定各条观测相互独立，且总体服从多元正态分布。
 *
 * @param data - Complete columns in matching row order. Supply [X, Y, Z] for r(X,Y) − r(X,Z)
 * or [X, Y, Z, W] for r(X,Y) − r(Z,W).
 *
 * 按相同行序提供完整的列。传入 [X, Y, Z] 比较 r(X,Y) − r(X,Z)，
 * 传入 [X, Y, Z, W] 比较 r(X,Y) − r(Z,W)。
 *
 * @returns The sample size, both correlations, their signed difference and a two-sided p-value.
 * With a shared variable the result includes Williams’ t and n − 3 degrees of freedom.
 * With distinct variables it includes Dunn and Clark’s asymptotic z.
 *
 * 返回样本量、两个相关系数、带符号的差值及双侧 p 值。
 * 共享一个变量时报告 Williams t 及自由度 n − 3，不共享变量时报告 Dunn–Clark 渐近 z。
 *
 * @throws If the sample size does not exceed the number of columns or the correlation matrix
 * is numerically singular, including constant or perfectly correlated columns.
 *
 * 样本量不超过列数，或相关矩阵在数值上奇异（包括常数列或完全相关的列）时抛出错误。
 */
export function compareDependentCorrelations(data: number[][]) {
  const k = data.length
  if (k !== 3 && k !== 4)
    throw new RangeError(
      tx('同一样本的相关比较需要三列或四列数据', 'Supply three or four columns from one sample.'),
    )
  const n = columns(data, k, k + 1)
  const r = symmetric(k, (i, j) => (i === j ? 1 : corr(data[i], data[j])))
  const factor = cholesky(r)
  const coefficient =
    factor && factor.logdet >= -5 ? (i: number, j: number) => fixed(r[i][j]) : refine(data)
  if (!coefficient)
    throw new RangeError(
      tx(
        '相关矩阵接近奇异，请检查常数列或共线性。',
        'The correlation matrix is singular or nearly singular. Check for constant or collinear columns.',
      ),
    )
  const u = coefficient(0, 1)
  const v = k === 3 ? coefficient(0, 2) : coefficient(2, 3)
  const difference = value(u - v)
  const result = { n, first: value(u), second: value(v), difference }
  if (k === 3) {
    const df = n - 3
    const other = coefficient(1, 2)
    const determinant =
      Number((square - u * u - v * v - other * other) * one + 2n * u * v * other) /
      Number(square * one)
    const denominator =
      (2 * (n - 1) * determinant) / df + (value(u + v) / 2) ** 2 * value(one - other) ** 3
    const t = difference * Math.sqrt(((n - 1) * value(one + other)) / denominator)
    return { ...result, method: 'williams' as const, t, df, p: t2p(t, df) }
  }

  // Dunn and Clark (1969), equations 9 and 15. Subtract the covariance
  // numerator before division to preserve a small variance of the difference.
  const a = coefficient(0, 2),
    b = coefficient(0, 3),
    c = coefficient(1, 2),
    d = coefficient(1, 3)
  const denominator = (square - u * u) * (square - v * v)
  const numerator =
    (a * one - u * c) * (d * one - v * c) +
    (b * one - v * a) * (c * one - u * a) +
    (a * one - v * b) * (d * one - u * b) +
    (b * one - u * d) * (c * one - v * d)
  const variance = Number(2n * denominator - numerator) / Number(denominator)
  if (!(variance > 0 && variance < 4))
    throw new RangeError(
      tx('相关系数之差的标准误无法估计。', 'Cannot estimate the standard error of the difference.'),
    )
  // sinh(atanh(u) − atanh(v)) = (u − v) / sqrt((1 − u²)(1 − v²)).
  const delta = Math.asinh((difference * Number(square)) / Math.sqrt(Number(denominator)))
  const z = delta * Math.sqrt((n - 3) / variance)
  return { ...result, method: 'dunnClark' as const, z, p: 2 * z2p(-Math.abs(z)) }
}
