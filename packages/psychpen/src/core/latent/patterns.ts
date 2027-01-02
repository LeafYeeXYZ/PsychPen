import { tx } from '../../locale.ts'
import { dot, matrix, multiply, spd, symmetric, zeros, type Matrix } from '../matrix.ts'
import { moments, type Columns } from './data.ts'

function collect(cols: Columns, groups: number) {
  const n = cols[0].length
  const flags = new Map<string, number[]>()
  if (cols.every((x) => x.every(Number.isFinite)))
    flags.set(
      '1'.repeat(cols.length),
      Array.from({ length: n }, (_, i) => i),
    )
  else
    for (let r = 0; r < n; r++) {
      let pattern = ''
      for (const col of cols) pattern += Number.isFinite(col[r]) ? '1' : '0'
      const rows = flags.get(pattern)
      if (rows) rows.push(r)
      else {
        if ((flags.size + 1) * cols.length ** 2 * groups > 8_000_000)
          throw new Error(
            tx(
              '缺失模式过多，请减少变量、合并组别或改用整行删除',
              'Too many missing-data patterns. Use fewer variables, combine groups or use listwise deletion',
            ),
          )
        flags.set(pattern, [r])
      }
    }
  return Array.from(flags, ([mask, rows]) => {
    const idx = cols.flatMap((_, i) => (mask[i] === '1' ? [i] : []))
    const absent = cols.flatMap((_, i) => (mask[i] === '0' ? [i] : []))
    if (!idx.length)
      throw new Error(tx('样本中存在整行缺失的记录', 'Some rows have no observed values'))
    return { idx, absent, rows, ...moments(cols, idx, rows) }
  })
}
export type Pattern = ReturnType<typeof collect>[number]
export function subset(a: Matrix, idx: number[]) {
  return idx.map((i) => idx.map((j) => a[i][j]))
}

function marginal(x: Float64Array) {
  let mean = 0,
    n = 0
  for (const v of x)
    if (Number.isFinite(v)) {
      mean += v
      n++
    }
  mean /= n
  let sum = 0
  for (const v of x) if (Number.isFinite(v)) sum += (v - mean) ** 2
  if (!(sum > 0))
    throw new Error(
      tx('变量缺少有效取值或方差为零', 'A variable has no valid values or zero variance'),
    )
  return { mean, variance: sum / n, n }
}
type Normal = { mean: number[]; cov: Matrix }

// EM for the unrestricted model needs only the sufficient statistics of each missingness pattern.
function completeMoments(
  initial: Normal,
  patterns: Pattern[],
  n: number,
  tolerance?: number,
): Normal {
  const p = initial.mean.length
  const seen = zeros(p)
  for (const { idx, n: count } of patterns)
    for (const i of idx) for (const j of idx) seen[i][j] += count
  if (seen.some((row) => row.some((v) => v === 0)))
    throw new Error(
      tx(
        '部分变量没有共同观测，无法估计 FIML 饱和模型',
        'Some variables have no joint observations for the saturated FIML model',
      ),
    )
  let { mean, cov } = initial
  const limit = 2000
  for (let iter = 0; iter < limit; iter++) {
    const next = Array<number>(p).fill(0),
      cross = zeros(p)
    for (const group of patterns) {
      const { idx, absent } = group,
        weight = group.n / n
      const m = mean.slice()
      const v = zeros(p)
      for (const [r, i] of idx.entries()) {
        m[i] = group.mean[r]
        for (const [s, j] of idx.entries()) v[i][j] = group.cov[r][s]
      }
      if (absent.length) {
        const w = spd(
          subset(cov, idx),
          tx(
            'FIML 饱和模型非正定，请检查重复或共线的变量',
            'The saturated FIML covariance matrix is not positive definite. Check for duplicates or collinearity',
          ),
        ).inverse
        const xy = matrix(absent.length, idx.length, (i, j) => cov[absent[i]][idx[j]])
        const regression = multiply(xy, w),
          pred = multiply(regression, group.cov)
        const diff = idx.map((i) => m[i] - mean[i])
        for (const [r, i] of absent.entries()) {
          m[i] += dot(regression[r], diff)
          for (const [s, j] of idx.entries()) v[j][i] = v[i][j] = pred[r][s]
          for (const [s, j] of absent.entries())
            v[i][j] = cov[i][j] + dot(regression[r], pred[s]) - dot(regression[r], xy[s])
        }
      }
      for (let i = 0; i < p; i++) {
        next[i] += weight * m[i]
        for (let j = 0; j <= i; j++) cross[i][j] += weight * (v[i][j] + m[i] * m[j])
      }
    }
    let delta = 0
    const updated = symmetric(p, (i, j) => {
      const v = cross[i][j] - next[i] * next[j]
      delta = Math.max(delta, Math.abs(v - cov[i][j]), Math.abs(next[i] - mean[i]))
      return v
    })
    mean = next
    cov = updated
    if (
      delta < (tolerance ?? 1e-12) ||
      (tolerance === undefined && iter + 1 === limit && delta < 1e-9)
    )
      return { mean, cov }
  }
  throw new Error(
    tx(
      'FIML 饱和模型未收敛，请检查缺失比例和缺失模式',
      'The saturated FIML model failed to converge. Check missingness rates and patterns',
    ),
  )
}

export function normalSample(columns: Columns, groups = 1, tolerance?: number) {
  const n = columns[0].length,
    p = columns.length
  const patterns = collect(columns, groups)
  const missing = patterns.length > 1 || patterns[0].absent.length > 0
  const stats = missing
    ? columns.map(marginal)
    : patterns[0].mean.map((mean, i) => ({
        mean,
        variance: patterns[0].cov[i][i],
        n,
      }))
  const full = missing
    ? completeMoments(
        {
          mean: stats.map((s) => s.mean),
          cov: symmetric(p, (i, j) => (i === j ? stats[i].variance : 0)),
        },
        patterns,
        n,
        tolerance,
      )
    : patterns[0]
  const decomposition = spd(
    full.cov,
    tx(
      '样本协方差矩阵非正定，请检查共线性、重复题或缺失情况',
      'The sample covariance matrix is not positive definite. Check collinearity, duplicate items and missing data',
    ),
  )
  return {
    columns,
    n,
    mean: full.mean,
    cov: full.cov,
    cuts: [],
    patterns,
    stats,
    decomposition,
    missing,
  }
}
export type NormalSample = ReturnType<typeof normalSample>
