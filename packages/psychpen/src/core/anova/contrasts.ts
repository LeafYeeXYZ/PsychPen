import { tx } from '../../locale.ts'
import { sum } from '../base.ts'
import { project, type Checkpoint } from '../qr.ts'
import type { Factor, Fixed } from './design.ts'

// Tensor products follow the measurement grid, with the last factor varying fastest.
export function basis(factors: Factor[], test: string[], fixed: Fixed, average = false) {
  let rows = [[1]]
  for (const { name, levels } of factors) {
    const k = levels.length
    const axis = test.includes(name)
      ? Array.from({ length: k - 1 }, (_, i) =>
          levels.map(
            (_level, j) => (j <= i ? 1 : j === i + 1 ? -(i + 1) : 0) / Math.sqrt((i + 1) * (i + 2)),
          ),
        )
      : [
          levels.map((v) =>
            fixed.has(name) ? Number(fixed.get(name) === v) : 1 / (average ? k : Math.sqrt(k)),
          ),
        ]
    rows = rows.flatMap((row) => axis.map((col) => row.flatMap((a) => col.map((b) => a * b))))
  }
  return rows
}

export function dot(x: number[], y: number[]) {
  return sum(x.map((v, i) => v * y[i]))
}

// QR of (C diag(1/sqrt(n)))' whitens the Type III cell-mean hypothesis without forming an inverse.
export async function hypothesis(rows: number[][], counts: number[], pause: Checkpoint) {
  const r = rows.map((row) => Float64Array.from(row, (v, i) => v / Math.sqrt(counts[i])))
  if (!(await project(r, rows.length, pause)))
    throw new RangeError(tx('无法估计指定效应', 'The requested effect is not estimable'))
  return (means: number[]) => {
    const z: number[] = []
    for (const [i, row] of rows.entries()) {
      let value = dot(row, means)
      for (let j = 0; j < i; j++) value -= r[i][j] * z[j]
      z.push(value / r[i][i])
    }
    return sum(z.map((v) => v * v))
  }
}
