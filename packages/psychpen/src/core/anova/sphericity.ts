import { sum } from '../base.ts'
import { c2p, f2p } from '../distribution/index.ts'

// Cholesky on the trace-normalized residual cross-product gives log(W) directly.
function logW(matrix: number[][]) {
  const l = matrix.map((row) => row.slice())
  let value = 0
  for (let i = 0; i < l.length; i++) {
    for (let j = 0; j <= i; j++) {
      let v = l[i][j]
      for (let k = 0; k < j; k++) v -= l[i][k] * l[j][k]
      if (i === j) {
        if (!(v > 64 * Number.EPSILON)) return NaN
        value += Math.log(v)
        l[i][i] = Math.sqrt(v)
      } else l[i][j] = v / l[j][j]
    }
  }
  return Math.min(0, value)
}

export function sphereTest(matrix: number[][], trace: number, df: number, conditions: number) {
  const d = matrix.length
  if (!(trace > 0))
    return { w: NaN, chi2: NaN, df: (d * (d + 1)) / 2 - 1, p: NaN, gg: NaN, hf: NaN, lower: 1 / d }
  const scaled = matrix.map((row) => row.map((v) => (v / trace) * d))
  const gg = Math.max(1 / d, Math.min(1, d / sum(scaled.map((row) => sum(row.map((v) => v * v))))))
  const estimate = ((df + 1) * d * gg - 2) / (d * (df - d * gg))
  const hf = Number.isFinite(estimate) && estimate >= gg ? Math.min(1, estimate) : NaN
  const log = df >= d ? logW(scaled) : NaN
  const rho = 1 - (2 * d * d + d + 2) / (6 * d * df)
  const chi2 = -df * rho * log
  const degrees = (d * (d + 1)) / 2 - 1
  const weight =
    ((d + 2) * (d - 1) * (d - 2) * (2 * d ** 3 + 6 * d ** 2 + 3 * conditions + 2)) /
    (288 * (df * d * rho) ** 2)
  const tail = Number.isFinite(chi2) ? c2p(chi2, degrees) : NaN
  const p = Number.isFinite(tail) ? tail + weight * (c2p(chi2, degrees + 4) - tail) : NaN
  return { w: Math.exp(log), chi2, df: degrees, p, gg, hf, lower: 1 / d }
}

export function corrections(
  test: ReturnType<typeof sphereTest> | undefined,
  f: number,
  df1: number,
  df2: number,
) {
  if (!test) return []
  return (['gg', 'hf', 'lower'] as const).map((method) => {
    const epsilon = test[method]
    return {
      method,
      epsilon,
      df1: df1 * epsilon,
      df2: df2 * epsilon,
      p:
        Number.isFinite(epsilon) && Number.isFinite(f) ? f2p(f, df1 * epsilon, df2 * epsilon) : NaN,
    }
  })
}
