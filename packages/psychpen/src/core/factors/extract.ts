import { tx } from '../../locale.ts'
import { cholesky, dot, eigenInPlace, matrix, spd, zeros, type Matrix } from '../matrix.ts'
import { minimize } from '../optimize.ts'
import { reflect, solveUpper } from '../qr.ts'

const minPsi = 0.005

/** @inline */
export type Extraction = 'minres' | 'pa' | 'ml'

function loadings(r: Matrix, k: number, psi: number[], ml: boolean) {
  const p = r.length
  const scale = ml ? psi.map(Math.sqrt) : undefined
  const reduced = r.map((row, i) => {
    if (scale) return row.map((v, j) => v / (scale[i] * scale[j]))
    const copy = row.slice()
    copy[i] = 1 - psi[i]
    return copy
  })
  const { values, vectors } = eigenInPlace(reduced)
  const roots = values.slice(0, k).map((v) => Math.sqrt(Math.max(0, v - (ml ? 1 : 0))))
  const load = matrix(p, k, (i, j) => vectors[i][j] * roots[j] * (scale ? scale[i] : 1))
  const h = load.map((row) => dot(row, row))
  return { load, h, values, vectors }
}

// 单因子内点解满足 ψᵢ = 1 − λᵢ²。消去 ψ 后，两种提取法都满足
// Σⱼ≠ᵢ (λᵢλⱼ − rᵢⱼ) wⱼ = 0，MINRES 用 w = λ，ML 用 w = λ / ψ。
function equations(r: Matrix, l: number[], ml: boolean, jacobian?: Float64Array[]) {
  const p = l.length
  const g = new Float64Array(p)
  for (let j = 0; j < p; j++) {
    const u = 1 - l[j] ** 2
    const w = ml ? l[j] / u : l[j]
    const dw = ml ? (1 + l[j] ** 2) / (u * u) : 1
    for (let i = 0; i < p; i++) {
      if (i === j) continue
      const residual = l[i] * l[j] - r[i][j]
      g[i] += residual * w
      if (jacobian) {
        jacobian[i][i] += l[j] * w
        jacobian[j][i] = l[i] * w + residual * dw
      }
    }
  }
  return g
}

function maxAbs(x: number[] | Float64Array) {
  let max = 0
  for (const v of x) max = Math.max(max, Math.abs(v))
  return max
}

// 仅对已收敛的内点解做一步 Newton 校正。按列存放非对称的 ML 雅可比矩阵。
function refineSingle(
  r: Matrix,
  ml: boolean,
  psi: number[],
  { load, h }: ReturnType<typeof loadings>,
) {
  const p = r.length
  if (p < 3 || psi.some((v) => v <= minPsi || v >= 1) || h.some((v) => 1 - v <= minPsi)) return
  const l = load.map((row) => row[0])
  const columns = l.map(() => new Float64Array(p))
  const g = equations(r, l, ml, columns)
  const before = maxAbs(g)
  if (before <= Number.EPSILON) return
  columns.push(g)
  for (let i = 0; i < p; i++) if (!reflect(columns, i)) return
  const step = solveUpper(columns, g, p)
  if (!(maxAbs(step) < 1e-4)) return
  const next = l.map((v, i) => v - step[i])
  if (next.some((v, i) => v * l[i] <= 0 || 1 - v * v <= minPsi)) return
  if (!(maxAbs(equations(r, next, ml)) < before)) return
  for (let i = 0; i < p; i++) {
    load[i][0] = next[i]
    h[i] = next[i] ** 2
  }
}

// 对角残差 h + ψ − 1 的 Newton 步。用保留子空间的投影 P 求导，
// 只需保留根与舍弃根之间的间隔，同一子空间内重根不影响校正。
// ML 对残差除以 ψ，求相对步长 Δψ / ψ，使线性系统保持对称。
function refineFactors(
  r: Matrix,
  k: number,
  ml: boolean,
  psi: number[],
  fit: ReturnType<typeof loadings>,
) {
  const p = r.length
  if (psi.some((v) => v <= minPsi || v >= 1)) return
  let previous = Infinity
  for (let t = 0; t <= 6; t++) {
    const { values, vectors, h } = fit
    if (!(values[k - 1] > (ml ? 1 : 0) && values[k - 1] - values[k] > 1e-10 * values[0])) return
    const g = h.map((v, i) => (v - (1 - psi[i])) / (ml ? psi[i] : 1))
    const norm = maxAbs(g)
    if (norm < 8e-15) return fit
    if (!(norm < previous) || t === 6) return norm < 5e-14 ? fit : undefined
    previous = norm
    // Cholesky 分解只读取下三角。先写 I − P ∘ P，再减去跨子空间的外积。
    const jac = zeros(p)
    for (let i = 0; i < p; i++) {
      for (let j = 0; j <= i; j++) {
        let projection = 0
        for (let a = 0; a < k; a++) projection += vectors[i][a] * vectors[j][a]
        jac[i][j] = (i === j ? 1 : 0) - projection * projection
      }
    }
    const cross = new Float64Array(p)
    for (let a = 0; a < k; a++) {
      for (let b = k; b < p; b++) {
        const weight =
          (2 * (ml ? (values[a] - 1) * values[b] : values[a])) / (values[a] - values[b])
        for (let i = 0; i < p; i++) {
          cross[i] = vectors[i][a] * vectors[i][b]
          const scaled = weight * cross[i]
          for (let j = 0; j <= i; j++) jac[i][j] -= scaled * cross[j]
        }
      }
    }
    const factor = cholesky(jac)
    if (!factor) return
    const { lower } = factor
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < i; j++) g[i] -= lower[i][j] * g[j]
      g[i] /= lower[i][i]
    }
    for (let i = p - 1; i >= 0; i--) {
      for (let j = i + 1; j < p; j++) g[i] -= lower[j][i] * g[j]
      g[i] /= lower[i][i]
    }
    const next = psi.map((v, i) => v - g[i] * (ml ? v : 1))
    if (next.some((v, i) => !(v > minPsi && v < 1 && Math.abs(v - psi[i]) < 0.1))) return
    psi = next
    fit = loadings(r, k, psi, ml)
  }
}

/** 主轴法迭代更新共同度。ML 与 MINRES 将未知量降为 p 个独特性。 */
export function extract(
  r: Matrix,
  k: number,
  method: Extraction,
  mode: 'fit' | 'auxiliary' | 'simulation' = 'fit',
) {
  const p = r.length
  const inv = spd(r).inverse
  let psi = inv.map((row, i) => 1 / row[i])
  let result
  if (method === 'pa') {
    for (let t = 0; t < 200; t++) {
      result = loadings(r, k, psi, false)
      if (result.values[k - 1] <= 0)
        throw new Error(
          tx(
            '主轴法得到非正的因子特征值，请减少因子数',
            'Nonpositive factor eigenvalue in principal axis factoring. Reduce the number of factors',
          ),
        )
      const delta = maxAbs(result.h.map((v, i) => v - (1 - psi[i])))
      if (delta < 8e-15) break
      if (delta < 0.05 && t % 4 === 1) {
        const refined = refineFactors(r, k, false, psi, result)
        if (refined) {
          result = refined
          break
        }
      }
      psi = result.h.map((v) => 1 - v)
      if (t === 199)
        throw new Error(
          tx(
            '主轴法未收敛，请减少因子数或更换提取方法',
            'Principal axis factoring failed to converge. Extract fewer factors or change methods',
          ),
        )
    }
  } else {
    const ml = method === 'ml'
    let last: { point: number[]; fit: ReturnType<typeof loadings> } | undefined
    const objective = (trial: number[]) => {
      const fit = loadings(r, k, trial, ml)
      last = { point: trial, fit }
      const { values, h } = fit
      let value = 0
      for (let i = k; i < p; i++) {
        const d = values[i]
        value += ml ? d - 1 - Math.log(d) : 0.5 * d * d
      }
      return { value, gradient: h.map((v, i) => (v + trial[i] - 1) / (ml ? trial[i] ** 2 : 1)) }
    }
    const bounds = {
      lower: r.map(() => minPsi),
      upper: r.map(() => 1),
      tolerance: mode === 'simulation' ? 1e-6 : 2e-8,
    }
    // 越过初始的平坦区后改用 Newton 步。边界解和不稳定的校正仍走完整的有界优化。
    if (k > 1 && mode === 'fit') {
      const start = minimize(psi, objective, { ...bounds, tolerance: 1e-3 })
      if (start.converged && last?.point === start.x)
        result = refineFactors(r, k, ml, start.x, last.fit)
    }
    if (!result) {
      let opt = minimize(psi, objective, bounds)
      // 三题或独立噪声偶尔出现很平的边界解。从最高复相关题的独特性下界重新估计。
      if (!opt.converged) {
        const index = psi.indexOf(Math.min(...psi))
        const start = psi.map((v, i) => (i === index ? minPsi : v))
        opt = minimize(start, objective, { ...bounds, iterations: 1000 })
      }
      if (!opt.converged)
        throw new Error(
          tx(
            '因子提取未收敛，请检查样本量和因子数',
            'Factor extraction failed to converge. Check the sample size and number of factors',
          ),
        )
      // 线搜索可能拒绝最后一次试探，只复用恰好被接受的分解。
      result = last?.point === opt.x ? last.fit : loadings(r, k, opt.x, ml)
      if (mode === 'fit') {
        if (k === 1) refineSingle(r, ml, opt.x, result)
        else result = refineFactors(r, k, ml, opt.x, result) ?? result
      }
    }
  }
  if (!result) throw new Error(tx('无法估计共同度', 'Communalities could not be estimated'))
  const { load, h } = result
  for (let j = 0; j < k; j++)
    if (load.reduce((s, row) => s + row[j], 0) < 0) for (const row of load) row[j] *= -1
  return { load, h }
}

export function commonRoots(r: Matrix, parallel = false) {
  const { h } = extract(r, 1, 'minres', parallel ? 'simulation' : 'fit')
  return eigenInPlace(r.map((row, i) => row.map((v, j) => (i === j ? h[i] : v)))).values
}
