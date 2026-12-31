import { tx } from '../../locale.ts'
import type { Factors } from '../../sem.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import { meanOffset } from '../moments.ts'
import { semOutput } from './advanced.ts'
import { latentColumns } from './columns.ts'
import { checkParameters } from './data.ts'
import { fitNormal, normalContext } from './normal.ts'
import { compile, specification, type SemTerm } from './specification.ts'

/**
 * Single-group latent moderation with matched product indicators and continuous variables.
 *
 * 使用连续变量和配对乘积指标的单组潜变量调节模型。
 */
export interface LatentInteractionOptions {
  /**
   * Disjoint blocks of at least three items. Pair the two interacting blocks in order,
   * with equal lengths and the marker first in each.
   *
   * 每个因子至少三题，题目不重叠。参与交互的两个因子题数相同，按顺序配对，标记题排在首位。
   */
  factors: Factors
  /**
   * Latent predictor X.
   *
   * 潜预测变量 X。
   */
  predictor: string
  /**
   * Latent moderator W.
   *
   * 潜调节变量 W。
   */
  moderator: string
  /**
   * Outcome Y, a factor or a continuous column.
   *
   * 结果变量 Y，可填因子名或连续变量列名。
   */
  outcome: string
  /**
   * Optional mediator M, a factor or a continuous column. Use a factor for second-stage moderation.
   *
   * 可选中介变量 M，可填因子名或连续变量列名。第二阶段调节须使用因子。
   */
  mediator?: string
  /**
   * With a mediator, moderate X → M (first, default) or M → Y (second).
   *
   * 有中介时，选择调节 X → M（第一阶段，默认）或 M → Y（第二阶段）。
   */
  stage?: 'first' | 'second'
  /**
   * Fixed values of W relative to its mean in marker units. Defaults to −1, 0 and 1.
   *
   * W 相对均值的指定取值，以标记题为单位。默认为 −1、0 和 1。
   */
  values?: readonly number[]
  /**
   * Robust MLR (default) or ML for the augmented data.
   *
   * 对含乘积指标的数据使用稳健 MLR（默认）或 ML。
   */
  estimator?: 'MLR' | 'ML'
  /**
   * Optional model name.
   *
   * 可选模型名称。
   */
  name?: string
}

const fields = [
  'name',
  'factors',
  'predictor',
  'moderator',
  'mediator',
  'outcome',
  'stage',
  'values',
  'estimator',
]

const pair = (a: string, b: string) => a + ' × ' + b

function interactionModel(options: LatentInteractionOptions) {
  if (!options || Object.keys(options).some((field) => !fields.includes(field)))
    throw new RangeError(
      tx('请检查潜变量调节模型字段', 'Check the latent moderation model fields.'),
    )
  const {
    factors,
    predictor: x,
    moderator: w,
    mediator: m,
    outcome: y,
    stage,
    values = [-1, 0, 1],
    estimator = 'MLR',
    name,
  } = options
  const roles = m === undefined ? [x, w, y] : [x, w, m, y]
  const second = stage === 'second'
  if (
    roles.some((v) => typeof v !== 'string' || !v.trim()) ||
    !factors ||
    typeof factors !== 'object' ||
    Array.isArray(factors) ||
    Object.keys(factors).some((key) => !roles.includes(key)) ||
    !Object.hasOwn(factors, x) ||
    !Object.hasOwn(factors, w) ||
    (stage !== undefined && (!m || !['first', 'second'].includes(stage))) ||
    (second && m && !Object.hasOwn(factors, m)) ||
    !['ML', 'MLR'].includes(estimator)
  )
    throw new RangeError(
      tx(
        '请选择 ML 或 MLR，指定潜预测变量和潜调节变量。第二阶段调节还需要潜中介变量',
        'Choose ML or MLR and latent X and W. Second-stage moderation also requires a latent mediator.',
      ),
    )
  if (
    !Array.isArray(values) ||
    !values.length ||
    !values.every(Number.isFinite) ||
    new Set(values).size !== values.length
  )
    throw new RangeError(
      tx('请指定互不重复的调节变量取值', 'Supply distinct finite values for the moderator.'),
    )
  checkParameters(values.length)
  const left = second && m ? m : x
  if (
    Object.values(factors).some(
      (block) =>
        !Array.isArray(block) ||
        block.length < 3 ||
        block.some((v) => typeof v !== 'string' || !v.trim()),
    ) ||
    factors[left].length !== factors[w].length
  )
    throw new RangeError(
      tx(
        '每个因子至少三题，参与交互的两个因子题数须相同',
        'Use at least three items per factor and equal numbers of items for the interacting factors.',
      ),
    )
  const product = pair(left, w)
  const products = factors[left].map((first, i) => {
    const other = factors[w][i]
    return {
      /**
       * Predictor or mediator indicator.
       *
       * 预测变量或中介变量的指标。
       */
      first,
      /**
       * Matched moderator indicator.
       *
       * 与之配对的调节变量指标。
       */
      second: other,
      /**
       * Name of the centered product.
       *
       * 中心化后的乘积指标名。
       */
      product: pair(first, other),
    }
  })
  const items = Object.values(factors).flat()
  const generated = products.map((t) => t.product)
  uniqueVariables([...roles, ...items, product, ...generated])
  const columns = [...items, ...roles.filter((v) => !Object.hasOwn(factors, v))]
  const target = m && !second ? m : y
  const terms: SemTerm[] = [
    { lhs: target, op: '~', rhs: left, label: 'slope' },
    { lhs: target, op: '~', rhs: w },
    { lhs: target, op: '~', rhs: product, label: 'interaction' },
  ]
  if (m) {
    terms.push(
      { lhs: y, op: '~', rhs: x },
      { lhs: second ? m : y, op: '~', rhs: w },
      { lhs: second ? m : y, op: '~', rhs: second ? x : m, label: 'other' },
    )
    // M is endogenous. Its disturbance can covary with the product formed from M and W.
    if (second) terms.push({ lhs: m, op: '~~', rhs: product })
  }
  const defined: Record<string, string> = {}
  for (const [i, value] of values.entries()) {
    defined['slope' + i] = 'slope + interaction * (' + value + ')'
    if (m) defined['indirect' + i] = 'slope' + i + ' * other'
  }
  if (m) defined.index = 'interaction * other'
  const spec = specification({
    name,
    estimator,
    factors: { ...factors, [product]: generated },
    terms,
    defined,
  })
  return { columns, products, spec, values }
}

export function interactionVariables(options: LatentInteractionOptions) {
  return interactionModel(options).columns
}

function center(column: Float64Array) {
  const first = column[0],
    offset = meanOffset(column)
  for (let i = 0; i < column.length; i++) column[i] = column[i] - first - offset
  return column
}

/**
 * Fit a latent interaction with double-mean-centered matched products. Non-marker loadings are free.
 * Delta-method intervals use the joint parameter covariance and treat the constructed columns as observed.
 *
 * 用双均值中心化的配对乘积指标拟合潜变量交互模型。非标记题载荷自由估计。
 * 计算 Delta 法区间时，将生成的指标视为观测列，使用参数的联合协方差。
 *
 * @typeParam T - Participant record type keyed by the original observed columns.
 *
 * 以原始观测列名为键的被试记录类型。
 *
 * @param rows - One record per participant. Complete cases must outnumber observed variables including generated products.
 *
 * 每名被试一条记录。完整记录数须大于含乘积指标在内的观测变量数。
 *
 * @param options - Pair interacting indicators by position. Omit `mediator` for an interaction predicting Y directly.
 *
 * 按位置配对参与交互的指标。省略 `mediator` 时，交互项直接预测 Y。
 *
 * @returns The fitted model and interaction estimate. `probes` gives simple slopes and, with a mediator, conditional indirect effects.
 *
 * 拟合模型和交互效应估计值。`probes` 给出简单斜率，有中介时还给出条件间接效应。
 */
export function fitLatentInteraction<T extends { [K in keyof T]: Observation[string] }>(
  rows: readonly T[],
  options: LatentInteractionOptions,
) {
  const { columns, products, spec, values } = interactionModel(options)
  const data = latentColumns(rows, columns, undefined, false, 0, false).groups[0]
  const byName = Object.fromEntries(columns.map((name, i) => [name, center(data[i])]))
  for (const { first, second, product } of products) {
    const a = byName[first],
      b = byName[second]
    const column = center(a.map((value, i) => value * b[i]))
    if (!column.every(Number.isFinite) || column.every((x) => x === 0))
      throw new RangeError(
        tx('乘积指标 {0} 溢出或无变异', 'Product {0} overflowed or has no variation.', product),
      )
    byName[product] = column
  }
  const p = spec.variables.length,
    n = data[0].length
  if (n <= p)
    throw new RangeError(
      tx(
        '完整样本量须超过含乘积指标的观测变量数',
        'Complete cases must outnumber observed variables including products.',
      ),
    )
  const ctx = normalContext(
    {
      p,
      n,
      data: [spec.variables.map((v) => byName[v])],
      ordinal: 0,
      scale: Array<number>(p).fill(1),
      center: Array<number>(p).fill(0),
    },
    spec.estimator === 'MLR',
  )
  const sample = ctx.samples[0],
    compiled = compile(spec, spec.variables, sample)
  const fit = fitNormal(compiled.design, ctx)
  const model = semOutput(spec, compiled, fit, sample, false)
  if (!model.diagnostics.identified || !model.diagnostics.proper)
    throw new RangeError(
      tx(
        '调节模型未识别或解不恰当，请检查指标及其配对',
        'Unidentified or improper moderation model. Check the indicators and their pairing.',
      ),
    )
  const derived = Object.fromEntries(model.defined.map((d) => [d.name, d]))
  const interaction = model.parameters.find((term) => term.label === 'interaction')
  if (!interaction) throw new Error(tx('缺少交互路径', 'Missing interaction path.'))
  return {
    /**
     * Product-indicator model with paths, covariances and fit diagnostics.
     *
     * 乘积指标模型的路径、协方差和拟合诊断。
     */
    model,
    /**
     * Matched indicators in loading order.
     *
     * 按载荷顺序列出的配对指标。
     */
    products,
    /**
     * Change in the moderated path for a one-unit increase in W.
     *
     * W 每增加一个单位，受调节路径系数的变化量。
     */
    interaction,
    /**
     * Conditional effects in the requested order.
     *
     * 按指定顺序列出的条件效应。
     */
    probes: values.map((value, i) => ({
      /**
       * Fixed moderator value in centered marker units.
       *
       * 调节变量在中心化标记题尺度上的指定值。
       */
      value,
      /**
       * Slope of X → Y, X → M or M → Y at this value.
       *
       * 此取值下 X → Y、X → M 或 M → Y 的简单斜率。
       */
      slope: derived['slope' + i],
      /**
       * Conditional indirect effect X → M → Y when a mediator is present.
       *
       * 有中介时，X → M → Y 的条件间接效应。
       */
      indirect: options.mediator ? derived['indirect' + i] : undefined,
    })),
    /**
     * Change in the indirect effect per unit of W, if a mediator was specified.
     *
     * 有中介时，W 每增加一个单位，间接效应的变化量。
     */
    index: options.mediator ? derived.index : undefined,
  }
}

/**
 * Joint model and conditional effects of a latent interaction.
 *
 * 潜变量交互的联合模型及条件效应。
 * @useDeclaredType
 */
export type LatentInteractionFit = ReturnType<typeof fitLatentInteraction>
