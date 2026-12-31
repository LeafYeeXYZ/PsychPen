import { tx } from '../../locale.ts'
import { dot, zeros, type Matrix } from '../matrix.ts'
import { extract } from './extract.ts'
import type { FactorInput } from './index.ts'
import { possibleFactors } from './options.ts'
import { rotate } from './rotate.ts'

type RetentionInput = Pick<FactorInput, 'columns' | 'extraction'> & {
  retention?: string[]
  vssMax?: number
}
type Spectrum = { values: number[]; vectors: Matrix }

function velicer(r: Matrix, { values: roots, vectors }: Spectrum) {
  const p = r.length
  const pairs = (p * (p - 1)) / 2
  const residual = zeros(p)
  const values = Array<number>(p).fill(NaN)
  const tolerance = p * Number.EPSILON * roots[0]
  let suggested = 0
  // Accumulate the remaining components instead of subtracting nearly all variance.
  for (let k = p - 1; k >= 0; k--) {
    if (k > 0) {
      for (let i = 0; i < p; i++) {
        const a = roots[k] * vectors[i][k]
        for (let j = 0; j <= i; j++) residual[i][j] += a * vectors[j][k]
      }
      // A cut inside a repeated eigenspace depends on the arbitrary choice of basis.
      if (roots[k - 1] - roots[k] <= tolerance || residual.some((row, i) => row[i] <= tolerance))
        continue
    }
    const x = k === 0 ? r : residual
    let ss = 0
    for (let i = 1; i < p; i++) for (let j = 0; j < i; j++) ss += x[i][j] ** 2 / (x[i][i] * x[j][j])
    values[k] = ss / pairs
  }
  for (let k = 1; k < p; k++) if (values[k] < values[suggested]) suggested = k
  return { values, suggested }
}

function empiricalKaiser(roots: number[], n: number) {
  const p = roots.length
  const upper = (1 + Math.sqrt(p / n)) ** 2
  let remaining = p
  const reference = roots.map((v, j) => {
    const threshold = Math.max(1, (upper * remaining) / (p - j))
    remaining -= v
    return threshold
  })
  let suggested = 0
  while (suggested < p && roots[suggested] > reference[suggested]) suggested++
  return { reference, suggested }
}

function simpleFit(r: Matrix, total: number, load: Matrix, complexity: number) {
  const simple = load.map((row) => {
    const indices = row.map((_, i) => i).toSorted((a, b) => Math.abs(row[b]) - Math.abs(row[a]))
    const kept = indices.slice(0, complexity)
    return row.map((x, j) => (kept.includes(j) ? x : 0))
  })
  // Include the diagonal, as in psych::VSS with its default diagonal = FALSE.
  let ss = 0
  for (let i = 0; i < r.length; i++)
    for (let j = 0; j <= i; j++)
      ss += (i === j ? 1 : 2) * (r[i][j] - dot(simple[i], simple[j])) ** 2
  return 1 - ss / total
}

function verySimpleStructure(r: Matrix, input: RetentionInput) {
  const allowed = possibleFactors(r.length)
  const { vssMax: limit = Math.min(8, allowed.length) } = input
  if (!allowed.includes(limit))
    throw new RangeError(
      tx(
        'VSS 最多比较的因子数须为 1 至 {0}',
        'Use a VSS maximum between 1 and {0}',
        allowed.length,
      ),
    )
  const total = r.reduce((s, row) => s + dot(row, row), 0)
  const failed: number[] = []
  const values = allowed.slice(0, limit).map((k) => {
    try {
      const fit = extract(r, k, input.extraction)
      // Keep the criterion comparable across different target dimensions and rotations.
      if (
        fit.h.every((h) => h >= 0 && h < 1) &&
        fit.load[0].every((_, j) => fit.load.some((row) => row[j] !== 0))
      ) {
        const { load } = rotate(fit.load, 'varimax')
        return [simpleFit(r, total, load, 1), k === 1 ? NaN : simpleFit(r, total, load, 2)]
      }
    } catch {
      // An inestimable candidate does not invalidate the other counts.
    }
    failed.push(k)
    return [NaN, NaN]
  })
  const suggested = [0, 1].map((j) => {
    let best = -Infinity,
      count = null
    for (const [i, row] of values.entries())
      if (row[j] > best) {
        best = row[j]
        count = i + 1
      }
    return count
  })
  return { values, suggested, failed }
}

export function retention(r: Matrix, input: RetentionInput, spectrum: Spectrum) {
  const selected = input.retention
  return {
    map: selected?.includes('map') ? velicer(r, spectrum) : undefined,
    ekc: selected?.includes('ekc')
      ? empiricalKaiser(spectrum.values, input.columns[0].length)
      : undefined,
    vss: selected?.includes('vss') ? verySimpleStructure(r, input) : undefined,
  }
}
