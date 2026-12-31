import { tx } from '../../locale.ts'
import { quantile, std } from '../base.ts'
import { dot, spd, type Matrix } from '../matrix.ts'
import { rowSampler } from '../mediation/sample.ts'
import { resample } from '../parallel/resample.ts'
import { moments, type Data, type Edge, type SemInput } from './data.ts'
import { sequence, type Parameter } from './model.ts'
import { estimateNormal, type ModelFit } from './normal.ts'
import type { OrdinalSample } from './ordinalSample.ts'
import { normalSample, subset, type NormalSample } from './patterns.ts'

export function products(effects: number[][][], paths: number[]) {
  return effects.map((terms) =>
    terms.reduce((sum, term) => sum + term.reduce((v, j) => v * paths[j], 1), 0),
  )
}

// Equal coefficients share an ID and a scale. Multiply in ID order so a permutation
// of the same factors cancels exactly, including in every bootstrap draw.
export function orderedProducts(effects: SemInput['effects'], paths: Parameter[]) {
  return effects.map((terms) =>
    terms.map((term) =>
      term.length < 3 ? term : term.toSorted((i, j) => paths[i].id - paths[j].id),
    ),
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

export interface SemJob {
  kind: 'sem'
  groups: Data['data']
  n: number
  paths: SemInput['paths']
  effects: SemInput['effects']
  scale: number[]
  refit?: Pick<ModelFit, 'model' | 'x'> & { metric: Matrix; patterns: number; constrained: boolean }
}

function split(groups: Data['data']) {
  const starts = [0]
  for (const [col] of groups) starts.push(starts[starts.length - 1] + col.length)
  return (rows: Uint32Array, g: number) =>
    groups.length === 1 ? rows : rows.subarray(starts[g], starts[g + 1])
}

export function semTask({ groups, n, paths, effects, scale, refit }: SemJob) {
  const indices = split(groups)
  const ordered = refit?.constrained
    ? refit.model.groups.map((group) => orderedProducts(effects, group.paths))
    : undefined
  const solve = recursive(paths),
    cols = sequence(groups[0].length)
  const buffers = refit && groups.map((group) => group.map((c) => new Float64Array(c.length)))
  function evaluate(rows: Uint32Array) {
    let coefficients: Matrix
    try {
      if (refit && buffers) {
        const samples = groups.map((group, g) => {
          const ids = indices(rows, g)
          for (let j = 0; j < group.length; j++) {
            const source = group[j],
              target = buffers[g][j]
            for (let i = 0; i < ids.length; i++) target[i] = source[ids[i]]
          }
          return normalSample(buffers[g], groups.length)
        })
        const fit = estimateNormal(refit.model, samples, n, {
          initial: refit.x,
          metric: refit.metric,
        })
        if (!fit.proper) return
        coefficients = refit.model.groups.map((group) => group.paths.map((t) => fit.x[t.id]))
      } else {
        coefficients = groups.map((group, g) => solve(moments(group, cols, indices(rows, g)).cov))
      }
    } catch {
      // Discard the whole replicate to keep group draws aligned.
      return
    }
    return coefficients.flatMap((group, g) => {
      const raw = group.map((v, i) => v * scale[i])
      return [...raw, ...products(ordered?.[g] ?? effects, raw)]
    })
  }
  return { evaluate, width: groups.length * (paths.length + effects.length) }
}

function interval(x: Float64Array) {
  x.sort()
  return [std(x), quantile(x, 0.025, true), quantile(x, 0.975, true)]
}

export function* bootstrap(
  input: SemInput,
  data: Data,
  fit: ModelFit,
  samples: NormalSample[] | OrdinalSample[],
  progress: (s: string) => void,
) {
  const { seed, B, paths, effects } = input
  const { data: groups, n } = data
  const endogenous = new Set(paths.map(([i]) => i))
  const simple =
    !input.equalPaths?.length &&
    !input.sizes.length &&
    input.covariances.every(([i]) => !endogenous.has(i)) &&
    samples.every((s) => 'missing' in s && !s.missing)
  const job: SemJob = {
    kind: 'sem',
    groups,
    n,
    paths,
    effects,
    scale: paths.map(([i, j]) => data.scale[i] / data.scale[j]),
    refit: simple
      ? undefined
      : {
          model: fit.model,
          constrained: !!input.equalPaths?.length,
          patterns: samples.reduce((sum, s) => sum + ('patterns' in s ? s.patterns.length : 0), 0),
          x: fit.x,
          metric: fit.vcov.map((row) => row.map((v) => v * n)),
        },
  }
  const { evaluate, width } = semTask(job)
  const count = paths.length + effects.length
  const out = Array.from({ length: width }, () => new Float64Array(B))
  const draw = rowSampler(seed),
    indices = split(groups)
  function sample(rows: Uint32Array) {
    for (let g = 0; g < groups.length; g++) draw(indices(rows, g))
  }
  function report(b: number) {
    if (b < B && b % 10 === 0)
      progress(tx('结构方程重抽样 {0} / {1}', 'SEM bootstrap {0} / {1}', b + 1, B))
  }
  report(0)
  const { used } = yield* resample(job, evaluate, sample, out, B, (_, attempts) => report(attempts))
  // Subtract before sorting so both routes come from the same bootstrap fit.
  const draws = ([g, k]: Edge) => out[g * count + paths.length + k].subarray(0, used)
  const contrasts =
    used >= 0.9 * B
      ? (input.indirectContrasts ?? []).map(([a, b]) => {
          const other = draws(b)
          return interval(draws(a).map((v, i) => v - other[i]))
        })
      : []
  const rows =
    used >= 0.9 * B
      ? out.map((buf, i) => {
          const x = buf.subarray(0, used)
          return [1 + Math.floor(i / count), 1 + (i % count), ...interval(x)]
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
    /**
     * Standard error and percentile limits in indirect contrast order, with the same 90% rule.
     *
     * 各间接效应对比的标准误和百分位区间上下限，同样要求至少 90% 的样本有效。
     */
    contrasts,
  }
}
