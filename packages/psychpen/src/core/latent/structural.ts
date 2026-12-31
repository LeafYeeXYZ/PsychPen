import { tx } from '../../locale.ts'
import { uniqueVariables } from '../groups.ts'
import type { Edge } from './data.ts'

/**
 * Measurement and structural equations with estimation settings for `prepareSem`.
 *
 * `prepareSem` 所用的测量方程、结构方程和估计设置。
 */
export interface StructuralOptions {
  /**
   * Observed outcomes with 2–8 ordered categories for WLSMV. Use the same categories across
   * groups. Regressions use a continuous latent response with unit residual variance.
   *
   * WLSMV 下有 2 至 8 个有序类别的观测因变量，各组须使用相同类别。
   * 回归采用残差方差固定为 1 的连续潜在反应。
   */
  orderedOutcomes?: readonly string[]
  /**
   * Latent variables and their indicators. Omit for observed-variable path analysis.
   *
   * 潜变量及其测量指标。仅含观测变量的路径分析可省略此项。
   */
  factors?: {
    /**
     * Unique latent variable name used in the structural equations.
     *
     * 结构方程中使用的潜变量名称，不得重名。
     */
    name: string
    /**
     * At least two distinct indicator columns, with the marker first.
     *
     * 至少两个不同的指标列名，定标指标排在首位。
     */
    items: string[]
  }[]
  /**
   * One equation per outcome. Paths must be acyclic and refer to factors in place of their indicators.
   *
   * 每个因变量对应一条方程。路径不能成环，方程中用因子名代替其测量指标。
   */
  equations: {
    /**
     * Name of the variable to predict.
     *
     * 因变量名称。
     */
    outcome: string
    /**
     * One or more distinct predictor names.
     *
     * 一个或多个互不重复的预测变量名称。
     */
    predictors: string[]
  }[]
  /**
   * Pairs of indicators or endogenous variables with correlated residuals.
   * Exogenous variables already covary.
   *
   * 需要估计残差协方差的指标或内生变量对。模型已允许外生变量之间相关。
   */
  covariances?: string[][]
  /**
   * Constrain the unstandardized paths in each block to one coefficient. Each tuple specifies
   * predictor, outcome and optionally group label. Omit the label for all groups.
   * Use each group-specific path in at most one block, once.
   *
   * 每个区块内的非标准化路径系数设为相等。每项依次列出预测变量、因变量和可选的组别标签。
   * 省略组别表示所有组。每组的每条路径最多指定一次。
   */
  equalPaths?: readonly (readonly (readonly [from: string, to: string, group?: string])[])[]
  /**
   * Subtract two specific indirect effects with the same endpoints. List all nodes in order.
   * Supply both group labels for a selected comparison or neither for one contrast per group.
   *
   * 两条起终点相同的特定间接效应之差。按顺序列出全部节点。
   * 同时指定两个组别标签可选择比较对象，均省略则在每组内分别比较。
   */
  indirectContrasts?: readonly {
    /**
     * Route of the first indirect effect.
     *
     * 第一个间接效应的路径。
     */
    first: readonly string[]
    /**
     * Route of the effect to subtract.
     *
     * 要减去的间接效应的路径。
     */
    second: readonly string[]
    /**
     * Group label for the first route.
     *
     * 第一条路径的组别标签。
     */
    firstGroup?: string
    /**
     * Group label for the second route.
     *
     * 第二条路径的组别标签。
     */
    secondGroup?: string
  }[]
  /**
   * WLSMV requires ordered indicators or outcomes and listwise deletion.
   *
   * WLSMV 要求有序指标或有序因变量，并采用整行删除。
   */
  estimator: 'ML' | 'MLR' | 'WLSMV'
  /**
   * Drop incomplete rows or use full information maximum likelihood with ML or MLR.
   *
   * 删除不完整的记录，或在 ML、MLR 下使用全信息极大似然法。
   */
  missing: 'listwise' | 'fiml'
  /**
   * Grouping column for comparing paths across groups. Omit to fit a single group.
   *
   * 比较组间路径差异的分组列名。省略时拟合单组模型。
   */
  group?: string
  /**
   * Number of bootstrap samples for ML, from 100 to 10,000. The default of 0 skips resampling.
   *
   * ML 估计的 Bootstrap 重抽样次数，可取 100 至 10,000 的整数。默认值 0 表示不重抽样。
   */
  B?: number
  /**
   * Integer bootstrap seed from 0 to 2,147,483,647. Defaults to 2026.
   *
   * Bootstrap 重抽样的随机种子，取 0 至 2,147,483,647 的整数，默认为 2026。
   */
  seed?: number
}

/**
 * Paths whose coefficient products sum to an indirect or total effect.
 *
 * 组成间接效应或总效应的路径。各路径系数乘积之和为对应的效应。
 *
 * @inline
 */
type Effect = {
  /**
   * Specific indirect, total indirect or total effect.
   *
   * 特定间接效应、总间接效应或总效应。
   */
  kind: 'indirect' | 'totalIndirect' | 'total'
  /**
   * Variables along a specific path, or the two endpoints for a total.
   *
   * 特定路径上的变量名，汇总效应只列出起点和终点。
   */
  nodes: string[]
  /**
   * Products of coefficients to sum, each given by one-based indices into `edges`.
   *
   * 需相加的路径系数乘积。每个乘积用 `edges` 中从 1 开始的路径编号表示。
   */
  products: number[][]
}

/**
 * Validate the model and enumerate paths and effects without fitting data.
 *
 * 检查模型设定并列出路径与效应，无需拟合数据。
 *
 * @param options - Acyclic equations with at least one predictor per outcome, plus any
 * factor definitions, ordered outcomes, residual covariances and grouping column.
 *
 * 无环方程组，每个因变量至少指定一个预测变量。可指定因子、有序因变量、残差协方差和分组列。
 *
 * @returns Variable names, edges, effects and model parameters. In `params`, variable and path
 * indices start at zero and refer to `names` and `edges`, respectively.
 *
 * 变量名、路径、效应及模型参数。
 * `params` 中的变量和路径分别按 `names` 和 `edges` 的顺序从 0 开始编号。
 */
export function structuralModel({
  factors = [],
  orderedOutcomes = [],
  equations,
  covariances = [],
  group,
}: Pick<StructuralOptions, 'factors' | 'orderedOutcomes' | 'equations' | 'covariances' | 'group'>) {
  if (!equations?.length || equations.some((eq) => !eq?.outcome || !eq.predictors?.length))
    throw new Error(
      tx(
        '请为每条方程指定因变量和至少一个预测变量',
        'Specify an outcome and at least one predictor for each equation.',
      ),
    )
  const latent = factors.map((f) => f?.name?.trim())
  if (factors.some((f) => !f?.name?.trim() || f.items?.length < 2 || !f.items))
    throw new Error(
      tx(
        '请命名每个潜变量，并至少选择两个指标',
        'Name each latent variable and select at least two indicators.',
      ),
    )
  const items = factors.flatMap((f) => f.items)
  uniqueVariables([...items, ...latent])
  const edges: { from: string; to: string }[] = []
  const variables = new Set<string>()
  for (const { outcome, predictors } of equations) {
    uniqueVariables(predictors)
    for (const from of predictors) {
      edges.push({ from, to: outcome })
      variables.add(from).add(outcome)
    }
  }
  const outcomes = equations.map((eq) => eq.outcome)
  if (new Set(outcomes).size !== outcomes.length)
    throw new Error(
      tx(
        '同一因变量的所有预测变量请放在一条方程中',
        'Place all predictors for an outcome in one equation.',
      ),
    )
  const nodes = [...variables]
  if (latent.some((v) => !variables.has(v)))
    throw new Error(
      tx(
        '每个潜变量都需参与结构方程，请检查因子名',
        'Each latent variable must appear in a structural equation. Check the factor names.',
      ),
    )
  if (nodes.some((v) => items.includes(v)))
    throw new Error(
      tx(
        '结构方程中请用对应潜变量替换测量指标',
        'Use the latent variable in place of its indicators in structural equations.',
      ),
    )
  if (
    !Array.isArray(orderedOutcomes) ||
    new Set(orderedOutcomes).size !== orderedOutcomes.length ||
    orderedOutcomes.some((v) => !outcomes.includes(v) || latent.includes(v))
  )
    throw new Error(
      tx(
        '有序因变量须为结构方程中的观测因变量，且不得重复',
        'List each ordered outcome once and use only observed outcomes of structural equations.',
      ),
    )
  const observed = [
    ...items,
    ...orderedOutcomes,
    ...nodes.filter((v) => !latent.includes(v) && !orderedOutcomes.includes(v)),
  ]
  const names = [...observed, ...latent]
  uniqueVariables(group ? [...names, group] : names)
  const id = (name: string) => names.indexOf(name) + 1
  const exogenous = nodes.filter((v) => !outcomes.includes(v))
  const covPairs = new Set<string>()
  const pairs = covariances.map((pair): Edge => {
    if (pair?.length !== 2 || pair[0] === pair[1] || pair.some((n) => !names.includes(n)))
      throw new Error(
        tx(
          '残差相关须选择模型中两个不同的变量',
          'Select two distinct model variables for a residual correlation.',
        ),
      )
    if (pair.some((v) => exogenous.includes(v)))
      throw new Error(
        tx(
          '外生变量之间已允许相关，残差相关请选择指标或内生变量',
          'Exogenous variables already covary. Select indicators or endogenous variables for residual correlations.',
        ),
      )
    const key = pair
      .map(id)
      .toSorted((a, b) => a - b)
      .join(',')
    if (covPairs.has(key))
      throw new Error(tx('请勿重复指定同一对残差相关', 'Specify each residual pair once.'))
    covPairs.add(key)
    return [id(pair[0]) - 1, id(pair[1]) - 1]
  })
  const effects: Effect[] = []
  const totals = new Map<string, { nodes: string[]; products: number[][] }>()
  const walk = (path: string[], terms: number[]) => {
    const from = path.at(-1)
    edges.forEach((edge, i) => {
      if (edge.from !== from) return
      if (path.includes(edge.to))
        throw new Error(
          tx(
            '路径中存在循环或自我预测，请指定无环结构',
            'Remove cycles and self-prediction from the path model',
          ),
        )
      const route = [...path, edge.to],
        product = [...terms, i + 1]
      if (product.length >= 2) {
        const key = id(path[0]) + ',' + id(edge.to)
        const total = totals.get(key) ?? { nodes: [path[0], edge.to], products: [] }
        total.products.push(product)
        totals.set(key, total)
        effects.push({
          kind: 'indirect',
          nodes: route,
          products: [product],
        })
        if (effects.length > 250)
          throw new Error(
            tx(
              '间接路径超过 250 条，请简化模型',
              'More than 250 indirect paths. Simplify the model.',
            ),
          )
      }
      walk(route, product)
    })
  }
  nodes.forEach((start) => walk([start], []))
  totals.forEach(({ nodes: ends, products }) => {
    const direct = edges.findIndex(({ from, to }) => from === ends[0] && to === ends[1])
    if (products.length > 1) effects.push({ kind: 'totalIndirect', nodes: ends, products })
    if (direct >= 0)
      effects.push({
        kind: 'total',
        nodes: ends,
        products: [...products, [direct + 1]],
      })
  })
  return {
    observed,
    names,
    edges,
    effects,
    params: {
      ...(orderedOutcomes.length ? { nOrderedOutcomes: orderedOutcomes.length } : {}),
      sizes: factors.map((f) => f.items.length),
      paths: edges.map((e): Edge => [id(e.to) - 1, id(e.from) - 1]),
      covariances: [
        ...exogenous.flatMap((a, i) =>
          exogenous.slice(i + 1).map((b): Edge => [id(a) - 1, id(b) - 1]),
        ),
        ...pairs,
      ],
      effects: effects.map((e) => e.products.map((term) => term.map((i) => i - 1))),
    },
  }
}
