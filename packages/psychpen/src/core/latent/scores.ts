import { normalKernel } from '../kernels.ts'
import type { Matrix } from '../matrix.ts'
import { wasm } from '../wasm.ts'
import type { Columns } from './data.ts'
import type { Pattern } from './patterns.ts'

type Score = {
  id: number
  wu: number[]
  wv: number[]
  c: number
  center: number
}

function scoreKernel(n: number, p: number, terms: Score[], meat: Matrix) {
  const k = terms.length
  if (n * k * (2 * p + k / 2) < 500_000 || n < 16) return
  const width = Math.min(n, 4096, Math.floor(524288 / p))
  const size = (k * (k + 1)) / 2
  const score = width * p + 2 * k * (p + 1)
  const w = wasm(normalKernel, (score + k + size) * 8, 'normalScores')
  if (!w) return
  const weights = w.base + width * p * 8,
    scratch = w.base + score * 8,
    out = scratch + k * 8
  const x = new Float64Array(w.memory.buffer, w.base, width * p),
    pairs = new Float64Array(w.memory.buffer, weights, 2 * k * (p + 1)),
    sums = new Float64Array(w.memory.buffer, out, size)
  // A parameter may already have contributions from earlier groups or missingness patterns.
  for (let j = 0, a = 0, t = 0; j < k; j++) {
    const { id, wu, wv, c, center } = terms[j]
    for (let i = 0; i < p; i++) {
      pairs[a++] = wu[i]
      pairs[a++] = wv[i]
    }
    pairs[a++] = c
    pairs[a++] = center
    for (let i = 0; i <= j; i++) sums[t++] = meat[id][terms[i].id]
  }
  return {
    width,
    x,
    sums,
    run: (rows: number) => w.normalScores(w.base, weights, scratch, out, rows, p, k),
  }
}

export function accumulateScores(
  columns: Columns,
  mean: number[],
  { idx, rows }: Pattern,
  terms: Score[],
  meat: Matrix,
) {
  const p = idx.length,
    kernel = scoreKernel(rows.length, p, terms, meat)
  if (kernel) {
    const { width, x, sums, run } = kernel
    for (let start = 0; start < rows.length; start += width) {
      const n = Math.min(width, rows.length - start)
      for (let i = 0; i < p; i++) {
        const col = columns[idx[i]],
          m = mean[idx[i]]
        for (let r = 0; r < n; r++) x[r * p + i] = col[rows[start + r]] - m
      }
      run(n)
    }
    for (let j = 0, t = 0; j < terms.length; j++)
      for (let i = 0; i <= j; i++) meat[terms[j].id][terms[i].id] = sums[t++]
    return
  }
  const values = new Float64Array(p),
    score = new Float64Array(terms.length)
  for (const r of rows) {
    for (let i = 0; i < p; i++) values[i] = columns[idx[i]][r] - mean[idx[i]]
    for (let j = 0; j < terms.length; j++) {
      const d = terms[j]
      let u = 0,
        v = 0
      for (let i = 0; i < p; i++) {
        u += values[i] * d.wu[i]
        v += values[i] * d.wv[i]
      }
      score[j] = u * (d.c + v) - d.center
      const row = meat[d.id]
      for (let i = 0; i <= j; i++) row[terms[i].id] += score[j] * score[i]
    }
  }
}
