import { cholesky } from '../matrix.ts'
import type { Implied } from './model.ts'
import type { NormalSample } from './patterns.ts'

// For T = L(model)^-1 L(sample), the covariance discrepancy is the sum of
// squared off-diagonal entries and t² - 1 - 2 log(t) on the diagonal.
// Expand at t = 1 to avoid losing the quadratic term near an exact fit.
function diagonal(d: number) {
  if (Math.abs(d) > 0.001) return d * d + 2 * (d - Math.log1p(d))
  return d * d * (2 + d * (-2 / 3 + d * (1 / 2 + d * (-2 / 5 + d / 3))))
}

export function normalDiscrepancy(samples: NormalSample[], fits: Implied[], raw: number) {
  let total = 0
  for (const [g, { missing, decomposition, mean, n }] of samples.entries()) {
    if (missing) return raw
    const p = mean.length
    const l = cholesky(fits[g].cov.slice(0, p).map((row) => row.slice(0, p)))?.lower
    if (!l) return raw
    // Solve for T - I and the whitened mean difference together.
    const t = decomposition.lower.map((row, i) => [
      ...row.slice(0, i + 1),
      mean[i] - fits[g].mean[i],
    ])
    let sum = 0
    for (let i = 0; i < p; i++) {
      const row = t[i]
      for (let j = 0; j <= i; j++) row[j] -= l[i][j]
      for (let k = 0; k < i; k++) {
        const weight = l[i][k]
        for (let j = 0; j <= k; j++) row[j] -= weight * t[k][j]
        row[i + 1] -= weight * t[k][k + 1]
      }
      for (let j = 0; j <= i + 1; j++) {
        row[j] /= l[i][i]
        sum += i === j ? diagonal(row[j]) : row[j] ** 2
      }
    }
    total += n * sum
  }
  return Number.isFinite(total) ? total : raw
}
