import { tx } from '../../locale.ts'
import { isNegligibleSS } from '../center.ts'
import { type Progress, regressions, summary } from './fit.ts'
import { rowSampler } from './sample.ts'

export interface MultipleJob {
  groups: Float64Array[][]
  edges: [number, number][]
  pathIndex: number[][]
  nM: number
  serial: boolean
  B: number
  seed: number
}

export function multiple(
  { groups, edges, pathIndex, nM, serial, B, seed }: MultipleJob,
  progress?: Progress,
) {
  const sample = rowSampler(seed)
  const y = nM + 1
  const direct = edges.findIndex(([from, to]) => from === 0 && to === y)
  const attempts = groups.map(() => 0)
  const estimates: number[][][] = []
  const differences: number[][][][] = []
  const runs: Float64Array[][] = []

  function effects(slopes: number[]) {
    const results = slopes.slice()
    let indirect = 0
    for (const path of pathIndex) {
      let product = 1
      for (const index of path) product *= slopes[index]
      results.push(product)
      indirect += product
    }
    results.push(indirect, slopes[direct], slopes[direct] + indirect)
    return results
  }

  for (const [g, columns] of groups.entries()) {
    // Putting shared predictors first lets all path regressions reuse one QR factorization.
    const controls = columns.slice(y + 1)
    const k = controls.length
    const order = [columns[0], ...controls, ...columns.slice(1, y + 1)]
    const position = (j: number) => (j === 0 ? 0 : j > y ? j - y : k + j)
    const fit = regressions(order)
    function slopes() {
      const coefficients: Float64Array[] = []
      for (let i = 1; i <= y; i++)
        coefficients.push(fit.slopes(k + i, serial || i === y ? k + i : k + 1))
      return edges.map(([from, to]) => coefficients[to - 1][position(from)])
    }
    if (!fit.fit())
      throw new Error(
        tx(
          '路径回归发生完全共线，请检查重复或线性相关的变量',
          'Perfect collinearity. Check the paths for duplicate or linearly dependent variables',
        ),
      )
    if (isNegligibleSS(fit.error(), fit.sums[k + y]))
      throw new Error(
        tx(
          '路径模型完全拟合，请检查因变量和预测变量的线性关系',
          'Perfect fit. Check for a linear dependence between the outcome and predictors',
        ),
      )
    const original = slopes()
    const point = effects(original)
    const standard = effects(
      edges.map(
        ([from, to], i) =>
          original[i] * (Math.sqrt(fit.sums[position(from)]) / Math.sqrt(fit.sums[position(to)])),
      ),
    )
    if (!standard.every(Number.isFinite))
      throw new Error(
        tx(
          '路径模型未稳定收敛，请检查变量量纲与共线性',
          'Unstable path estimates. Check variable scales and collinearity',
        ),
      )
    const draws = point.map(() => new Float64Array(B))
    const idx = new Uint32Array(columns[0].length)
    let valid = 0
    while (valid < B && attempts[g] < 2 * B) {
      attempts[g]++
      sample(idx)
      if (!fit.fit(idx)) continue
      const row = effects(slopes())
      if (!row.every(Number.isFinite)) continue
      for (let j = 0; j < draws.length; j++) draws[j][valid] = row[j]
      valid++
      progress?.(g * B + valid, groups.length * B)
    }
    if (valid < B)
      throw new Error(
        tx(
          '有效重抽样不足，请检查各组的样本量与变量变异',
          'Too few valid bootstrap samples. Check group sizes and variation',
        ),
      )
    estimates.push(point.map((value, j) => [...summary(value, draws[j]), standard[j]]))
    const effectsOnly = draws.slice(edges.length)
    const diff = new Float64Array(B)
    differences.push(
      runs.map((previous, i) =>
        previous.map((a, j) => {
          const b = effectsOnly[j]
          for (let r = 0; r < B; r++) diff[r] = a[r] - b[r]
          const index = edges.length + j
          return summary(estimates[i][index][0] - point[index], diff)
        }),
      ),
    )
    runs.push(effectsOnly)
  }
  return { estimates, differences, attempts }
}
