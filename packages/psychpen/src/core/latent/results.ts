import { tx } from '../../locale.ts'
import type { Matrix } from '../matrix.ts'
import { orderedProducts, products } from './bootstrap.ts'
import type { Data, Moments, SemInput } from './data.ts'
import { blocks, estimate, type Parameter } from './model.ts'
import type { ModelFit } from './normal.ts'
import {
  confidence,
  indirectDifferences,
  pathGradients,
  pathRow,
  type EffectGradient,
} from './pathInference.ts'

export function coefficients(fit: ModelFit, { scale, p }: Data, cfa: boolean) {
  const loadings: Matrix = [],
    covariances: Matrix = []
  for (const [g, group] of fit.model.groups.entries()) {
    const { cov, residual } = fit.fits[g]
    for (const t of [...group.loadings, ...group.covariances]) {
      const { i, j, id } = t,
        b = estimate(t, fit.x)
      const loading = t.kind === 'path'
      const factor = loading ? scale[i] / scale[j] : scale[i] * scale[j]
      const se = id < 0 ? 0 : Math.sqrt(fit.vcov[id][id]) * factor
      const inference = confidence(b * factor, se).slice(0, 4)
      if (loading)
        loadings.push([
          g + 1,
          j + 1 - (cfa ? p : 0),
          i + 1,
          ...inference,
          b * Math.sqrt(Math.abs(cov[j][j]) / cov[i][i]),
        ])
      else {
        const std = b / Math.sqrt(residual[i][i] * residual[j][j])
        covariances.push(
          cfa ? [g + 1, i - p + 1, j - p + 1, std] : [g + 1, i + 1, j + 1, ...inference, std],
        )
      }
    }
  }
  return {
    /**
     * Each row gives the group, factor, indicator, loading, standard error, z, p and standardized loading.
     *
     * 每行依次给出组别、因子、指标、载荷、标准误、z 值、p 值和标准化载荷。
     */
    loadings,
    /**
     * Each SEM row gives the group, two variable indices, covariance, standard error, z, p and correlation.
     *
     * SEM 结果每行依次给出组别、两个变量编号、协方差、标准误、z 值、p 值和相关系数。
     */
    covariances,
  }
}

export function measurementQuality(
  fit: ModelFit,
  sizes: number[],
  samples: Moments[],
  loadings: Matrix,
) {
  const quality: Matrix = [],
    htmt: Matrix = []
  const itemGroups = blocks(sizes)
  for (const [g, sample] of samples.entries()) {
    const { cov } = sample
    const abs = (i: number, j: number) => Math.abs(cov[i][j]) / Math.sqrt(cov[i][i] * cov[j][j])
    const mono = itemGroups.map((items, f) => {
      if (fit.proper) {
        const lambda = loadings.filter((r) => r[0] === g + 1 && r[1] === f + 1).map((r) => r[7])
        const numerator = lambda.reduce((s, l) => s + l, 0) ** 2
        const squared = lambda.reduce((s, l) => s + l ** 2, 0)
        quality.push([
          g + 1,
          f + 1,
          numerator / (numerator + lambda.length - squared),
          squared / lambda.length,
          Number(lambda.some((l) => l < 0)),
        ])
      }
      let sum = 0
      for (const i of items) for (const j of items) if (i > j) sum += abs(i, j)
      return (sum * 2) / (items.length * (items.length - 1))
    })
    for (let a = 0; a < itemGroups.length; a++)
      for (let b = a + 1; b < itemGroups.length; b++) {
        let sum = 0
        for (const i of itemGroups[a]) for (const j of itemGroups[b]) sum += abs(i, j)
        const denom = itemGroups[a].length * itemGroups[b].length * Math.sqrt(mono[a] * mono[b])
        htmt.push([g + 1, a + 1, b + 1, denom > 0 ? sum / denom : NaN])
      }
  }
  return {
    /**
     * For a proper solution, each row gives the group, factor, composite reliability, average variance
     * extracted and a flag equal to 1 if any loading is negative.
     *
     * 得到恰当解时，每行依次给出组别、因子、组合信度、平均方差提取量和负载荷标记。
     * 只要该因子有负载荷，标记就为 1。
     */
    quality,
    /**
     * Each row gives the group, two factor indices and their heterotrait–monotrait ratio.
     *
     * 每行依次给出组别、两个因子编号及其异质特质与同质特质相关比率（HTMT）。
     */
    htmt,
  }
}

export function meanDifferences(fit: ModelFit, data: Data) {
  if (!fit.proper) return []
  const values = fit.model.groups.flatMap((group, g) =>
    group.means.map(({ id, i }, f) => {
      const factor = data.scale[i]
      return [g + 1, f + 1, ...confidence(fit.x[id] * factor, Math.sqrt(fit.vcov[id][id]) * factor)]
    }),
  )
  return values.every((row) => Number.isFinite(row[3]) && row[3] > 0) ? values : []
}

export function pathResults(input: SemInput, fit: ModelFit, data: Data) {
  const { scale } = data,
    { vcov } = fit
  const paths: Matrix = [],
    effects: Matrix = [],
    r2: Matrix = [],
    standardizedPaths: Matrix = [],
    standardizedEffects: Matrix = [],
    gradients: EffectGradient[] = []
  const multiplier = ({ i, j }: Parameter) => scale[i] / scale[j]
  const value = (a: Parameter) => fit.x[a.id] * multiplier(a)
  for (const [g, group] of fit.model.groups.entries()) {
    const { cov, residual } = fit.fits[g],
      terms = group.paths
    const b = terms.map(value),
      uncertainty = pathGradients(fit, g, data)
    const beta = terms.map(({ i, j, id }) => fit.x[id] * Math.sqrt(cov[j][j] / cov[i][i]))
    for (const [k, t] of terms.entries()) {
      const variance = vcov[t.id][t.id] * multiplier(t) * multiplier(t)
      if (!(variance > 0 && Number.isFinite(variance)))
        throw new Error(
          tx(
            '路径参数协方差异常，请检查模型识别和残差相关',
            'Invalid path covariance. Check identification and residual correlations',
          ),
        )
      paths.push(pathRow(g, k, b[k], Math.sqrt(variance), beta[k]))
      standardizedPaths.push(uncertainty.inference(t.j, t.i, beta[k], t.id))
    }
    const ordered = input.equalPaths?.length ? orderedProducts(input.effects, terms) : input.effects
    const raw = products(ordered, b),
      std = input.equalPaths?.length ? undefined : products(input.effects, beta)
    for (const [k, contributions] of ordered.entries()) {
      const {
        estimate: standardized,
        error,
        interval,
        factor,
        from,
        to,
      } = uncertainty.effect(contributions, b, input.effects[k][0], raw[k], std?.[k])
      if (input.indirectContrasts?.length)
        gradients.push({
          raw: uncertainty.raw.slice(),
          std: uncertainty.std.slice(),
          factor,
          from,
          to,
        })
      standardizedEffects.push(interval)
      effects.push(pathRow(g, k, raw[k], error, standardized))
    }
    const outcomes = new Set(terms.map((t) => t.i))
    for (let i = 0; i < cov.length; i++)
      if (i < group.loadings.length || outcomes.has(i))
        r2.push([g + 1, i + 1, 1 - residual[i][i] / cov[i][i]])
  }
  return {
    /**
     * Regression coefficients by group in the order of the input paths.
     *
     * 各组的回归系数，按输入路径的顺序排列。
     */
    paths,
    /**
     * Indirect and total effects by group in the order of the input effects.
     *
     * 各组的间接效应和总效应，按输入效应的顺序排列。
     */
    effects,
    /**
     * Each row gives the group, variable index and R² for an indicator or outcome.
     *
     * 每行依次给出组别、变量编号和该指标或因变量的 R²。
     */
    r2,
    /**
     * Standard error and 95% confidence limits for each standardized path, in path row order.
     *
     * 标准化路径系数的标准误及 95% 置信区间上下限，与 paths 逐行对应。
     */
    standardizedPaths,
    /**
     * Standard error and 95% confidence limits for each standardized effect, in effect row order.
     *
     * 标准化效应的标准误及 95% 置信区间上下限，与 effects 逐行对应。
     */
    standardizedEffects,
    /**
     * Group and effect indices for each route, raw difference, standard error, z, p and 95% limits,
     * standardized difference, standard error and 95% limits. Indices start at one.
     *
     * 两条路径各自的组别与效应编号、非标准化差值、标准误、z 值、p 值及 95% 置信区间上下限、
     * 标准化差值、标准误及 95% 置信区间上下限。编号从 1 开始。
     */
    contrasts: indirectDifferences(input, effects, gradients, vcov),
  }
}
