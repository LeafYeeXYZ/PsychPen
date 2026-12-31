import { tx } from '../../locale.ts'
import { quantile, std } from '../base.ts'
import { dot, spd, type Matrix } from '../matrix.ts'
import { rowSampler } from '../mediation/sample.ts'
import { moments, type Data, type SemInput } from './data.ts'
import { sequence } from './model.ts'
import { estimateNormal, type ModelFit } from './normal.ts'
import { normalSample, subset } from './patterns.ts'

export function products(effects: number[][][], paths: number[]) {
  return effects.map((terms) =>
    terms.reduce((sum, term) => sum + term.reduce((v, j) => v * paths[j], 1), 0),
  )
}

// With complete data and uncorrelated disturbances, Gaussian ML for recursive
// observed-variable models reduces to separate least squares regressions.
function recursive(paths: SemInput['paths']) {
  const equations = new Map<number, number[]>()
  for (const [k, [i]] of paths.entries()) {
    const ids = equations.get(i) ?? []
    ids.push(k)
    equations.set(i, ids)
  }
  return (cov: Matrix) => {
    spd(cov)
    const b = Array<number>(paths.length)
    for (const [i, ids] of equations) {
      const x = ids.map((k) => paths[k][1])
      const inv = spd(subset(cov, x)).inverse,
        cross = x.map((j) => cov[i][j])
      for (const [a, k] of ids.entries()) b[k] = dot(inv[a], cross)
    }
    return b
  }
}

export function bootstrap(
  input: SemInput,
  data: Data,
  fit: ModelFit,
  progress: (s: string) => void,
) {
  const { seed, B, paths, effects } = input
  const count = paths.length + effects.length
  const out = Array.from({ length: data.data.length * count }, () => new Float64Array(B))
  const draw = rowSampler(seed),
    indices = data.data.map((c) => new Uint32Array(c[0].length))
  const endogenous = new Set(paths.map(([i]) => i))
  const simple =
    !input.sizes.length &&
    input.covariances.every(([i]) => !endogenous.has(i)) &&
    data.data.every((group) => group.every((c) => c.every(Number.isFinite)))
  const solve = recursive(paths),
    cols = sequence(data.p)
  const metric = fit.vcov.map((row) => row.map((v) => v * data.n))
  const scale = paths.map(([i, j]) => data.scale[i] / data.scale[j])
  let used = 0
  for (let b = 0; b < B; b++) {
    if (b % 10 === 0) progress(tx('结构方程重抽样 {0} / {1}', 'SEM bootstrap {0} / {1}', b + 1, B))
    for (const ids of indices) draw(ids)
    let coefficients: Matrix
    try {
      if (simple) {
        coefficients = data.data.map((group, g) => solve(moments(group, cols, indices[g]).cov))
      } else {
        const samples = data.data.map((group, g) =>
          normalSample(
            group.map((c) => Float64Array.from(indices[g], (r) => c[r])),
            data.data.length,
          ),
        )
        const refit = estimateNormal(fit.model, samples, data.n, { initial: fit.x, metric })
        if (!refit.proper) continue
        coefficients = fit.model.groups.map((group) => group.paths.map((t) => refit.x[t.id]))
      }
    } catch {
      // Discard the whole replicate to keep group draws aligned.
      continue
    }
    const all = coefficients.flatMap((group) => {
      const raw = group.map((v, i) => v * scale[i])
      return [...raw, ...products(effects, raw)]
    })
    if (all.every(Number.isFinite)) {
      for (let i = 0; i < out.length; i++) out[i][used] = all[i]
      used++
    }
  }
  const rows =
    used >= 0.9 * B
      ? out.map((buf, i) => {
          const x = buf.subarray(0, used)
          x.sort()
          return [
            1 + Math.floor(i / count),
            1 + (i % count),
            std(x),
            quantile(x, 0.025, true),
            quantile(x, 0.975, true),
          ]
        })
      : []
  return {
    /**
     * Number of bootstrap samples with valid estimates in every group.
     *
     * 所有组均得到有效估计的 Bootstrap 样本数。
     */
    used,
    /**
     * Each row gives the group, term index (paths first), standard error and 95% percentile limits.
     * Empty if fewer than 90% of samples are usable.
     *
     * 每行依次给出组别、参数编号（先路径后效应）、标准误和 95% 百分位置信区间上下限。
     * 有效样本数不足重抽样次数的 90% 时返回空数组。
     */
    rows,
  }
}
