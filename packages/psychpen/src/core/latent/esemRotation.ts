import { tx } from '../../locale.ts'
import { rotate } from '../factors/rotate.ts'
import {
  dot,
  gram,
  matrix,
  multiply,
  positive,
  quad,
  spd,
  transpose,
  zeros,
  type Matrix,
} from '../matrix.ts'

export function turn(a: Matrix, i: number, j: number, c: number, s: number) {
  for (const row of a) {
    const x = row[i],
      y = row[j]
    row[i] = c * x + s * y
    row[j] = c * y - s * x
  }
}

function singular() {
  return new Error(
    tx(
      '旋转解不稳定，请核对指标或减少因子数',
      'The rotation is unstable. Check the indicators or reduce the factor count.',
    ),
  )
}

function normalized(load: Matrix) {
  return load.map((row) => {
    const norm = Math.sqrt(dot(row, row))
    if (!(norm > 0)) throw singular()
    return row.map((v) => v / norm)
  })
}

// A general-specific turn minimizes a weighted sum of squares. For two
// specifics only the product of their squared loadings varies with the angle.
function biquartimin(start: Matrix) {
  const a = start.map((row) => row.slice()),
    k = a[0].length
  for (let sweep = 0; sweep < 1000; sweep++) {
    let change = 0
    for (let i = 0; i < k; i++)
      for (let j = i + 1; j < k; j++) {
        let diff = 0,
          cross = 0
        for (const row of a) {
          const x = row[i] ** 2 - row[j] ** 2,
            y = 2 * row[i] * row[j]
          if (i === 0) {
            let weight = 0
            for (let l = 1; l < k; l++) if (l !== j) weight += row[l] ** 2
            diff += weight * x
            cross += weight * y
          } else {
            diff += x * x - y * y
            cross += 2 * x * y
          }
        }
        const angle = Math.atan2(cross, diff) / (i === 0 ? 2 : 4)
        change = Math.max(change, Math.abs(angle))
        turn(a, i, j, Math.cos(angle), Math.sin(angle))
      }
    if (change < 2e-15) {
      let loss = 0
      for (const row of a)
        for (let i = 1; i < k; i++) for (let j = i + 1; j < k; j++) loss += (row[i] * row[j]) ** 2
      return { load: a, loss }
    }
  }
}

function transform(a: Matrix, bifactor: boolean) {
  const initial = rotate(a, 'varimax').load
  let best = initial
  if (bifactor) {
    let loss = Infinity
    // Try each varimax axis as the general factor, plus the fitted basis.
    for (const start of [
      a,
      ...transpose(initial).map((_, i) =>
        initial.map((row) => {
          const copy = row.slice()
          copy[0] = row[i]
          copy[i] = row[0]
          return copy
        }),
      ),
    ]) {
      const fit = biquartimin(start)
      if (fit && fit.loss < loss) {
        best = fit.load
        loss = fit.loss
      }
    }
    if (!Number.isFinite(loss)) throw singular()
    const [general, ...specific] = transpose(best)
    specific.sort((x, y) => dot(y, y) - dot(x, x))
    best = transpose(
      [general, ...specific].map((col) =>
        col.reduce((s, v) => s + v, 0) < 0 ? col.map((v) => -v) : col,
      ),
    )
  }
  const at = transpose(a)
  const t = multiply(spd(gram(at)).inverse, multiply(at, best))
  if (gram(t).some((row, i) => row.some((v, j) => Math.abs(v - Number(i === j)) > 1e-12)))
    throw singular()
  return t
}

// Differentiate the rotation stationarity equations C_ij = g_i' b_j - g_j' b_i.
// b is the Kaiser-normalized pattern and g the criterion gradient with respect to b.
function constraints(load: Matrix, bifactor: boolean, pairs: number[][]) {
  const b = normalized(load),
    n = b.length,
    k = b[0].length
  const cross = gram(transpose(b))
  return pairs.map(([i, j]) => {
    return b.flatMap((row, r) => {
      const x = row[i],
        y = row[j],
        d = Array<number>(k).fill(0)
      if (bifactor && i === 0) {
        let rest = 0
        for (let h = 1; h < k; h++)
          if (h !== j) {
            rest += row[h] ** 2
            d[h] = -2 * x * y * row[h]
          }
        d[i] = -y * rest
        d[j] = -x * rest
      } else {
        d[i] = y * (y * y - 3 * x * x)
        d[j] = x * (3 * y * y - x * x)
        if (!bifactor) {
          const diff = (cross[i][i] - cross[j][j]) / n
          d[i] += y * diff + (2 * x * cross[i][j]) / n
          d[j] += x * diff - (2 * y * cross[i][j]) / n
        }
      }
      const radial = dot(row, d),
        norm = Math.sqrt(dot(load[r], load[r]))
      return d.map((v, h) => (v - row[h] * radial) / norm)
    })
  })
}

export function rotateEsem(raw: Matrix, m: number, bifactor: boolean, ids: Matrix, vcov: Matrix) {
  const k = raw[0].length
  const t = transform(normalized(raw.slice(0, m)), bifactor)
  const load = multiply(raw, t)
  const pairs = t.flatMap((_, i) => t.slice(i + 1).map((_row, j) => [i, i + 1 + j]))
  const derivative = constraints(load.slice(0, m), bifactor, pairs)
  const tangent = matrix(load.length * k, pairs.length, (index, h) => {
    const [i, j] = pairs[h],
      row = load[Math.floor(index / k)],
      col = index % k
    return col === i ? row[j] : col === j ? -row[i] : 0
  })
  const hessian = multiply(derivative, tangent.slice(0, m * k))
  const curvature = positive(hessian, 1e-10)
  if (!curvature || hessian.some((row, i) => row[i] < 1e-10 * m)) throw singular()
  // C=0 implies dθ = −(∂C/∂θ)⁻¹ (∂C/∂L) dL. Only indicators determine θ,
  // but the same random turn also changes every structural coefficient.
  const direct = zeros(load.length * k, vcov.length)
  for (const [r, row] of ids.entries())
    for (const [i, id] of row.entries())
      if (id >= 0) for (let j = 0; j < k; j++) direct[r * k + j][id] = t[i][j]
  const adjusted = multiply(
    multiply(tangent, curvature.inverse),
    multiply(derivative, direct.slice(0, m * k)),
  )
  const se = matrix(load.length, k, (i, j) => {
    const index = i * k + j
    const gradient = direct[index].map((v, r) => v - adjusted[index][r])
    const variance = quad(gradient, vcov)
    if (!(variance > 0 && Number.isFinite(variance))) throw singular()
    return Math.sqrt(variance)
  })
  return { load, se }
}
