import { tx } from '../../locale.ts'
import { dot, eigenInPlace, matrix, spd, type Matrix } from '../matrix.ts'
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
  return { load, h, values }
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

function maxAbs(x: Float64Array) {
  let max = 0
  for (const v of x) max = Math.max(max, Math.abs(v))
  return max
}

// 仅对已收敛的内点解做一步 Newton 校正。按列存放非对称的 ML 雅可比矩阵。
function refine(r: Matrix, ml: boolean, psi: number[], { load, h }: ReturnType<typeof loadings>) {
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
      const delta = result.h.reduce((s, v, i) => s + (v + psi[i] - 1), 0)
      psi = result.h.map((v) => 1 - v)
      if (Math.abs(delta) < 0.001) break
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
    if (k === 1 && mode === 'fit') refine(r, ml, opt.x, result)
  }
  if (!result) throw new Error(tx('无法估计共同度', 'Communalities could not be estimated'))
  const { load, h } = result
  for (let j = 0; j < k; j++)
    if (load.reduce((s, row) => s + row[j], 0) < 0) for (const row of load) row[j] *= -1
  return { load, h }
}

export function commonRoots(r: Matrix, parallel = false) {
  const { h } = extract(r, 1, 'minres', parallel ? 'simulation' : 'auxiliary')
  return eigenInPlace(r.map((row, i) => row.map((v, j) => (i === j ? h[i] : v)))).values
}
