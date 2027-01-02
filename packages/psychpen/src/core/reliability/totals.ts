import { invalidValue } from '../../validation.ts'
import { sum } from '../base.ts'
import { isNegligibleSS } from '../center.ts'
import { centeredSquares, columnStats, MIN_NORMAL } from '../moments.ts'

// Pairwise sums shorten the chain of rounding errors on long columns.
function itemStats(col: number[], total: Float64Array) {
  const origin = col[0]
  let shifted = 0
  for (let start = 0; start < col.length; start += 128) {
    const end = Math.min(start + 128, col.length)
    let part = 0
    let i = start
    for (; i + 3 < end; i += 4) {
      const x = col[i],
        y = col[i + 1],
        z = col[i + 2],
        w = col[i + 3]
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(w))
        invalidValue()
      const a = x - origin,
        b = y - origin,
        c = z - origin,
        d = w - origin
      total[i] += a
      total[i + 1] += b
      total[i + 2] += c
      total[i + 3] += d
      part += a + b + (c + d)
    }
    for (; i < end; i++) {
      const x = col[i]
      if (!Number.isFinite(x)) invalidValue()
      const d = x - origin
      total[i] += d
      part += d
    }
    shifted += part
  }
  const offset = shifted / col.length
  return { offset, mean: origin + offset, squares: centeredSquares(col, origin, offset) }
}

// Summing differences preserves small score changes. Restore the original scale for means.
function summarize(items: number[][], unit = 1) {
  const n = items[0].length
  const total = new Float64Array(n)
  const stats = items.map((col) => itemStats(col, total))
  const offsets = stats.map((stat) => stat.offset)
  const means = stats.map((stat) => stat.mean)
  const vs = stats.map((stat) => stat.squares / (n - 1))
  const origin = sum(items.map((col) => col[0]))
  const summary = columnStats(total)
  const vt = summary.squares / (n - 1)
  const sv = sum(vs)
  return {
    columns: items,
    unit,
    total,
    totalMean: origin + summary.mean,
    // Opposing items can leave only rounding error in otherwise constant totals.
    vt: isNegligibleSS(vt, sv) ? 0 : vt,
    offsets,
    means,
    vs,
    sv,
  }
}

// Rescale all items together to preserve variance ratios outside the normal floating-point range.
export function scaleSummary(items: number[][]) {
  const stats = summarize(items)
  const { vt, sv } = stats
  if (
    Number.isFinite(vt) &&
    Number.isFinite(sv) &&
    sv >= MIN_NORMAL &&
    (vt === 0 || vt >= MIN_NORMAL)
  )
    return stats
  let largest = 0
  for (const col of items) {
    for (const x of col) largest = Math.max(largest, Math.abs(x - col[0]))
  }
  if (!largest) return stats
  const unit = 2 ** Math.min(1023, Math.floor(Math.log2(largest)))
  const shift = Number.isFinite(largest)
  const columns = items.map((col) => col.map((x) => (shift ? x - col[0] : x) / unit))
  const scaled = summarize(columns, unit)
  scaled.means = scaled.means.map((v, i) => (shift ? items[i][0] : 0) + v * unit)
  scaled.totalMean = sum(scaled.means)
  return scaled
}
