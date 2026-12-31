import { tx } from '../../locale.ts'
import { sum } from '../base.ts'
import {
  dot,
  gram,
  identity,
  inverse,
  matrix,
  multiply,
  spd,
  transpose,
  zeros,
  type Matrix,
} from '../matrix.ts'
import { threads, type Input, type Phase } from '../parallel/jobs.ts'
import { targetLoss, targetRotation, type Target } from './target.ts'

/**
 * Choose a rotation for the loading matrix or retain the unrotated solution.
 *
 * 选择载荷矩阵的旋转方法，或保留未旋转的结果。
 *
 * @inline
 */
export type Rotation = 'none' | 'varimax' | 'promax' | 'geominQ' | 'oblimin' | 'target'

// Each angle maximizes the pairwise varimax criterion on Kaiser-normalized loadings.
function varimax(a: Matrix) {
  const p = a.length,
    k = a[0].length
  for (let sweep = 0; sweep < 1000; sweep++) {
    let largest = 0
    for (let i = 0; i < k; i++) {
      for (let j = i + 1; j < k; j++) {
        let u = 0,
          v = 0,
          diff = 0,
          cross = 0
        for (const row of a) {
          const x = row[i] ** 2 - row[j] ** 2,
            y = 2 * row[i] * row[j]
          u += x
          v += y
          diff += x * x - y * y
          cross += x * y
        }
        const angle = Math.atan2(2 * (cross - (u * v) / p), diff - (u * u - v * v) / p) / 4
        largest = Math.max(largest, Math.abs(angle))
        if (Math.abs(angle) < 2e-15) continue
        const c = Math.cos(angle),
          s = Math.sin(angle)
        for (const row of a) {
          const x = row[i],
            y = row[j]
          row[i] = x * c + y * s
          row[j] = y * c - x * s
        }
      }
    }
    if (k === 2 || largest < 2e-15) return a
  }
  throw new Error(tx('Varimax 旋转未收敛', 'Varimax rotation failed to converge'))
}

type Criterion = 'oblimin' | 'geominQ'

function criterion(load: Matrix, method: Criterion) {
  const k = load[0].length
  let value = 0
  const gradient = load.map((row) => {
    if (method === 'geominQ') {
      const geo = Math.exp(row.reduce((s, v) => s + Math.log(v * v + 0.01), 0) / k)
      value += geo
      return row.map((v) => (2 * geo * v) / (k * (v * v + 0.01)))
    }
    const len = dot(row, row)
    return row.map((v) => {
      const other = len - v * v
      value += (v * v * other) / 4
      return v * other
    })
  })
  return { value, gradient }
}

// Keep columns on the unit sphere with projected Barzilai–Borwein steps and a nonmonotone line search.
function projected(a: Matrix, method: Criterion | Target, start: Matrix, refine = false) {
  const k = a[0].length
  const recent: number[] = []
  let t = start,
    previous: Matrix | undefined,
    last: Matrix | undefined
  function state(b: Matrix) {
    const inv = inverse(b)
    const load = multiply(a, transpose(inv))
    return {
      load,
      inv,
      ...(typeof method === 'string' ? criterion(load, method) : targetLoss(load, method)),
    }
  }
  let current = state(t)
  for (let iter = 0; iter < 2000; iter++) {
    const { gradient, load, value, inv } = current
    const cross = zeros(k)
    for (let row = 0; row < load.length; row++) {
      for (let i = 0; i < k; i++) {
        for (let j = 0; j < k; j++) cross[i][j] += load[row][i] * gradient[row][j]
      }
    }
    const g = multiply(cross, inv)
    const tangent = zeros(k)
    let norm = 0
    for (let j = 0; j < k; j++) {
      let normal = 0
      for (let i = 0; i < k; i++) normal += t[i][j] * g[j][i]
      for (let i = 0; i < k; i++) {
        tangent[i][j] = normal * t[i][j] - g[j][i]
        norm += tangent[i][j] ** 2
      }
    }
    if (norm < (refine ? 1e-28 : 1e-10)) return { load, t }
    let step = 2
    if (previous && last) {
      let ss = 0,
        sy = 0
      for (let i = 0; i < k; i++)
        for (let j = 0; j < k; j++) {
          const delta = t[i][j] - previous[i][j]
          ss += delta * delta
          sy += delta * (tangent[i][j] - last[i][j])
        }
      step = Math.min(20, Math.max(1e-10, ss / Math.abs(sy)))
    }
    recent.push(value)
    if (recent.length > 10) recent.shift()
    const target = Math.max(...recent)
    previous = t
    last = tangent
    for (let attempt = 0; attempt < 25; attempt++, step /= 2) {
      const next = matrix(k, k, (i, j) => t[i][j] - step * tangent[i][j])
      for (let j = 0; j < k; j++) {
        let len = 0
        for (let i = 0; i < k; i++) len += next[i][j] ** 2
        const length = Math.sqrt(len)
        for (let i = 0; i < k; i++) next[i][j] /= length
      }
      const candidate = state(next)
      const slack = refine ? 8 * Number.EPSILON * (1 + Math.abs(target)) : 0
      if (candidate.value <= target - 0.5 * step * norm + slack) {
        t = next
        current = candidate
        break
      }
    }
    if (t === previous) break
  }
  throw new Error(
    tx(
      '旋转未收敛，请检查因子相关或更换旋转方法',
      'Rotation failed to converge. Check factor correlations or try another rotation',
    ),
  )
}

export type RotationJob = { kind: 'rotation'; load: Matrix; method: Criterion }

function trial(a: Matrix, method: Criterion, start: Matrix) {
  let solution
  try {
    solution = projected(a, method, start)
  } catch {
    return
  }
  let simple = 0,
    score = 0
  for (const row of solution.load) {
    const squares = row.map((v) => v * v)
    for (const v of row) if (Math.abs(v) < 0.15) simple++
    score += sum(squares) ** 2 / (dot(squares, squares) || 1)
  }
  return { simple, score, t: solution.t }
}

function unpack(values: Float64Array, k: number) {
  return matrix(k, k, (i, j) => values[i * k + j])
}

export function rotationTask({ load, method }: RotationJob) {
  return (input: Input) => {
    const fit = trial(load, method, unpack(new Float64Array(input), load[0].length))
    return fit ? new Float64Array([fit.simple, fit.score, ...fit.t.flat()]) : new Float64Array()
  }
}

export function* bestStart(a: Matrix, method: Criterion, normal: () => number, available: number) {
  const k = a[0].length
  function initial(b: number) {
    const cols: Matrix = []
    for (let j = 0; j < k; j++) {
      const v = Array.from({ length: k }, normal)
      for (const col of cols) {
        const projection = dot(v, col)
        for (let i = 0; i < k; i++) v[i] -= projection * col[i]
      }
      const length = Math.sqrt(dot(v, v))
      cols.push(v.map((x) => x / length))
    }
    return b === 0 ? identity(k) : transpose(cols)
  }
  const attempts = 20
  let best: ReturnType<typeof trial>
  let winner = Infinity
  function collect(b: number, fit: ReturnType<typeof trial>) {
    if (!fit) return
    // Preserve the first successful start in a tie regardless of reply order.
    if (
      !best ||
      fit.simple > best.simple ||
      (fit.simple === best.simple &&
        (fit.score < best.score || (fit.score === best.score && b < winner)))
    ) {
      best = fit
      winner = b
    }
  }
  // The coordinator builds each orthogonal starting matrix in stream order.
  const workers =
    threads(
      Math.max(available + 1, (a.length * k * k) / 4000),
      128 * k * (k + a.length),
      attempts + 1,
    ) - 1
  if (workers < 2 || k < 3) {
    for (let b = 0; b < attempts; b++) collect(b, trial(a, method, initial(b)))
  } else {
    let index = 0
    yield {
      workers,
      model: { kind: 'rotation', load: a, method },
      next() {
        if (index === attempts) return
        const b = index++
        const start = initial(b)
        return {
          input: new Float64Array(start.flat()).buffer,
          finish(result) {
            if (!(result instanceof Float64Array)) collect(b, trial(a, method, start))
            else if (result.length)
              collect(b, { simple: result[0], score: result[1], t: unpack(result.subarray(2), k) })
          },
        }
      },
    } satisfies Phase
  }
  if (!best)
    throw new Error(
      tx(
        '没有收敛的斜交旋转，请减少因子数或改用正交旋转',
        'Oblique rotation failed to converge. Extract fewer factors or use an orthogonal rotation',
      ),
    )
  return best.t
}

function transform(a: Matrix, rotation: Rotation, start?: Matrix) {
  const k = a[0].length
  if (k === 1 || rotation === 'none') return { load: a, phi: identity(k) }
  if (rotation === 'oblimin' || rotation === 'geominQ') {
    const { load, t } = projected(a, rotation, start ?? identity(k), true)
    return { load, phi: gram(transpose(t)) }
  }
  const lengths = a.map((row) => Math.sqrt(dot(row, row)) || 1)
  const weighted = a.map((row, i) => row.map((v) => v / lengths[i]))
  const scaled = varimax(weighted)
  if (rotation === 'varimax')
    return { load: scaled.map((row, i) => row.map((v) => v * lengths[i])), phi: identity(k) }
  // Promax fits a signed fourth-power target on the Kaiser-normalized scale.
  const target = scaled.map((row) => row.map((v) => v * Math.abs(v) ** 3))
  const xt = transpose(scaled)
  const fit = multiply(spd(gram(xt)).inverse, multiply(xt, target))
  const covariance = gram(inverse(fit))
  const scale = covariance.map((row, i) => Math.sqrt(row[i]))
  const phi = matrix(k, k, (i, j) => covariance[i][j] / (scale[i] * scale[j]))
  const load = multiply(scaled, fit).map((row, i) => row.map((v, j) => v * scale[j] * lengths[i]))
  return { load, phi }
}

export function rotate(a: Matrix, rotation: Rotation, start?: Matrix, target?: Target) {
  if (rotation === 'target')
    return targetRotation(a, target, (pattern, initial) => projected(a, pattern, initial, true))
  const result = transform(a, rotation, start)
  const signs = transpose(result.load).map((col) => (sum(col) < 0 ? -1 : 1))
  const structure = transpose(multiply(result.load, result.phi))
  const contribution = transpose(result.load).map((col, i) => dot(col, structure[i]))
  const order = contribution.map((_, i) => i).toSorted((i, j) => contribution[j] - contribution[i])
  const phi = order.map((i) => order.map((j) => result.phi[i][j] * signs[i] * signs[j]))
  const load = result.load.map((row) => order.map((i) => signs[i] * row[i]))
  return { load, phi, variance: order.map((i) => contribution[i]) }
}
