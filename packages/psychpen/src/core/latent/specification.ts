import { tx } from '../../locale.ts'
import { uniqueVariables } from '../groups.ts'
import { positive } from '../matrix.ts'
import { constraints } from './constraints.ts'
import { checkParameters, type Estimator, type Moments } from './data.ts'
import { validLabel } from './expressions.ts'
import {
  implied,
  numbering,
  sequence,
  starting,
  topology,
  type Design,
  type Model,
  type Parameter,
} from './model.ts'
import { subset } from './patterns.ts'

/**
 * A free parameter unless fixed. A term replaces the default for its position.
 *
 * 参数默认为自由估计。显式指定的参数会覆盖相应位置的默认设定。
 */
export interface SemTerm {
  /**
   * Factor for a loading, outcome for a regression, otherwise the variable of interest.
   *
   * 载荷填写因子，回归填写因变量，其他参数填写目标变量。
   */
  lhs: string
  /**
   * Loading, regression, (co)variance, intercept or mean, or ordinal threshold.
   *
   * 依次为载荷、回归、方差或协方差、截距或均值、有序阈值。
   */
  op: '=~' | '~' | '~~' | '~1' | '|'
  /**
   * Indicator, predictor, second variable (repeat for a variance) or threshold such as t1. Omit for ~1.
   *
   * 指标、预测变量、第二个变量（方差重复填写同一变量）或阈值编号（如 t1）。~1 省略此项。
   */
  rhs?: string
  /**
   * Known value in original units. Incompatible with a start or label.
   *
   * 原始单位下的固定值，不能同时指定初值或标签。
   */
  fixed?: number
  /**
   * Initial value for a free parameter, in original units.
   *
   * 原始单位下的自由参数初值。
   */
  start?: number
  /**
   * Identifier for expressions. Repeating a label constrains estimates to equality.
   *
   * 表达式中的参数名。重复同一标签会约束参数相等。
   */
  label?: string
}

/**
 * Single-group recursive measurement or structural model, fitted on complete rows.
 *
 * 用完整记录拟合的单组递归测量模型或结构模型。
 */
export interface SemModel {
  /**
   * Unique name in a comparison. Defaults to the model number.
   *
   * 比较中不重复的模型名称。默认使用模型序号。
   */
  name?: string
  /**
   * MLR by default. WLSMV treats all observed variables as ordinal indicators.
   *
   * 默认 MLR。WLSMV 将全部观测变量视作有序指标。
   */
  estimator?: Estimator
  /**
   * Indicators in marker order by factor. An indicator may load on multiple factors.
   * With variance scaling, use an empty list for a higher-order factor predicting at least three first-order factors.
   *
   * 各因子的指标，标记题排在首位。允许指标在多个因子上有载荷。
   * 方差定标时，可用空列表声明至少预测三个一阶因子的高阶因子。
   */
  factors?: Readonly<Record<string, readonly string[]>>
  /**
   * Add or override paths, loadings, (co)variances, means, intercepts and thresholds.
   *
   * 添加或改写路径、载荷、方差、协方差、均值、截距和阈值。
   */
  terms?: readonly SemTerm[]
  /**
   * Fix the first loading (default) or the factor disturbance variance to one.
   *
   * 将首个载荷（默认）或因子残差方差固定为 1。
   */
  scaling?: 'marker' | 'variance'
  /**
   * Suppress automatic covariances between exogenous factors.
   *
   * 取消外生因子之间默认估计的协方差。
   */
  orthogonal?: boolean
  /**
   * Include observed intercepts with ML or MLR. Defaults to true only when a ~1 term is present.
   *
   * 在 ML 或 MLR 下纳入观测变量截距。默认仅在指定 ~1 时启用。
   */
  meanStructure?: boolean
  /**
   * During ML or MLR fitting, set each target label to an arithmetic expression in other
   * parameter labels. For example, `{ c: 'a*b' }` equates a direct path to a product.
   * Targets cannot have starting values or depend on themselves, even indirectly.
   *
   * ML 或 MLR 拟合时，将各目标标签的值约束为其他参数标签的算术表达式。
   * 例如，`{ c: 'a*b' }` 将直接路径约束为两条路径的乘积。
   * 目标参数不能设置初值，也不能直接或间接依赖自身。
   */
  constraints?: Readonly<Record<string, string>>
  /**
   * Named arithmetic expressions in labels and previously defined quantities.
   *
   * 用参数标签及先前定义的派生量组成的具名算术表达式。
   */
  defined?: Record<string, string>
  /**
   * Expressions to test jointly against zero.
   *
   * 联合检验是否为零的一组表达式。
   */
  wald?: string[]
}

function name(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !value.trim())
    throw new RangeError(
      tx(
        '模型、变量和因子名称不能为空',
        'Model, variable and factor names must be nonempty strings.',
      ),
    )
}
function fields(value: unknown, allowed: string[]) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !allowed.includes(k))
  )
    throw new RangeError(tx('模型或参数设定包含无效字段', 'Invalid model or parameter fields.'))
}
const key = ({ lhs, op, rhs }: SemTerm) =>
  JSON.stringify(op === '~~' && rhs !== undefined && rhs < lhs ? [rhs, op, lhs] : [lhs, op, rhs])

export function specification(model: SemModel, index = 0) {
  fields(model, [
    'name',
    'estimator',
    'factors',
    'terms',
    'scaling',
    'orthogonal',
    'meanStructure',
    'constraints',
    'defined',
    'wald',
  ])
  const {
    name: title = String(index + 1),
    estimator = 'MLR',
    scaling = 'marker',
    orthogonal = false,
    terms = [],
    factors = {},
  } = model
  name(title)
  if (
    !['ML', 'MLR', 'WLSMV'].includes(estimator) ||
    !['marker', 'variance'].includes(scaling) ||
    typeof orthogonal !== 'boolean' ||
    (model.meanStructure !== undefined && typeof model.meanStructure !== 'boolean') ||
    !Array.isArray(terms) ||
    !factors ||
    typeof factors !== 'object' ||
    Array.isArray(factors)
  )
    throw new RangeError(
      tx('请检查估计方法、定标和模型设定', 'Check the estimator, scaling and model specification.'),
    )
  if (
    model.constraints !== undefined &&
    (estimator === 'WLSMV' ||
      !model.constraints ||
      typeof model.constraints !== 'object' ||
      Array.isArray(model.constraints))
  )
    throw new RangeError(
      tx(
        '拟合约束须为对象，且仅适用于 ML 或 MLR',
        'Use an object for fitting constraints with ML or MLR only.',
      ),
    )
  const latent = Object.keys(factors)
  const observed = new Set<string>()
  const items = new Map<string, string[]>()
  for (const factor of latent) {
    name(factor)
    const block = factors[factor]
    if (!Array.isArray(block))
      throw new RangeError(tx('因子 {0} 缺少指标', 'Factor {0} needs indicators.', factor))
    uniqueVariables([...block])
    for (const item of block) {
      name(item)
      observed.add(item)
    }
    items.set(factor, [...block])
  }
  const ordered = estimator === 'WLSMV'
  const explicit = new Map<string, SemTerm>()
  let hasMean = false
  for (const term of terms) {
    fields(term, ['lhs', 'op', 'rhs', 'fixed', 'start', 'label'])
    const { op, lhs, rhs, fixed, start, label } = term
    name(lhs)
    if (op !== '~1') name(rhs)
    if (
      !['=~', '~', '~~', '~1', '|'].includes(op) ||
      (op === '~1' && rhs !== undefined) ||
      (fixed !== undefined &&
        (!Number.isFinite(fixed) || start !== undefined || label !== undefined)) ||
      (start !== undefined && !Number.isFinite(start)) ||
      (label !== undefined && !validLabel(label))
    )
      throw new RangeError(
        tx(
          '请检查 {0} 的运算符、标签、固定值和初值',
          'Check the operator, label, fixed value and start for {0}.',
          lhs,
        ),
      )
    if (explicit.has(key(term)))
      throw new RangeError(
        tx('参数重复指定：{0} {1} {2}', 'Duplicate term {0} {1} {2}.', lhs, op, rhs ?? ''),
      )
    explicit.set(key(term), term)
    if (op === '=~') {
      const block = items.get(lhs)
      if (!block || items.has(rhs ?? ''))
        throw new RangeError(
          tx(
            '载荷须从已定义因子指向观测指标',
            'A loading requires a declared factor and an observed indicator.',
          ),
        )
      if (!block.includes(rhs ?? '')) block.push(rhs ?? '')
    }
    if (op === '~1') hasMean = true
    if (op === '|' && (!ordered || items.has(lhs) || !/^t[1-9]\d*$/.test(rhs ?? '')))
      throw new RangeError(
        tx(
          '阈值仅用于 WLSMV 有序指标，编号从 t1 开始',
          'Thresholds require WLSMV indicators and are numbered from t1.',
        ),
      )
    if (
      ordered &&
      ((op === '~' && (!items.has(lhs) || !items.has(rhs ?? ''))) ||
        (op === '~~' && lhs === rhs && !items.has(lhs)) ||
        (op === '~1' && !items.has(lhs)))
    )
      throw new RangeError(
        tx(
          'WLSMV 使用 Delta 定标，仅允许潜变量回归、潜变量方差和潜均值',
          'With WLSMV Delta scaling, specify regressions, variances and means only for factors.',
        ),
      )
    if (!items.has(lhs)) observed.add(lhs)
    if (rhs !== undefined && op !== '|' && !items.has(rhs)) observed.add(rhs)
  }
  for (const [factor, block] of items) {
    if (block.length) continue
    const children = terms.filter(
      (t) => t.op === '~' && t.rhs === factor && t.fixed !== 0 && items.get(t.lhs)?.length,
    )
    const variance = explicit.get(key({ lhs: factor, rhs: factor, op: '~~' }))
    if (scaling !== 'variance' || children.length < 3 || (variance && variance.fixed !== 1))
      throw new RangeError(
        tx(
          '无直接指标的因子 {0} 须固定方差为 1，并预测至少三个一阶因子',
          'Without direct indicators, factor {0} needs unit variance and paths to at least three first-order factors.',
          factor,
        ),
      )
  }
  if (
    (ordered && model.meanStructure !== undefined) ||
    (!ordered && hasMean && model.meanStructure === false)
  )
    throw new RangeError(
      tx(
        '均值结构与估计方法或截距设定冲突',
        'The mean structure conflicts with the estimator or intercepts.',
      ),
    )
  if (
    !observed.size ||
    (ordered && [...observed].some((v) => ![...items.values()].some((block) => block.includes(v))))
  )
    throw new RangeError(
      tx(
        '请指定观测变量，WLSMV 要求每个指标都有因子载荷',
        'Specify observed variables. Each WLSMV indicator needs a loading.',
      ),
    )
  const variables = [...observed]
  uniqueVariables([...variables, ...latent])
  checkParameters(variables.length + latent.length)
  return {
    title,
    model,
    estimator,
    ordered,
    variables,
    latent,
    items,
    explicit,
    meanStructure: ordered || (model.meanStructure ?? hasMean),
  }
}

export function semVariables(model: SemModel) {
  return specification(model).variables
}

export type Specification = ReturnType<typeof specification>

export function compile(spec: Specification, variables: string[], sample: Moments) {
  const { model, items, latent, explicit, ordered, meanStructure } = spec
  const p = variables.length,
    names = [...variables, ...latent],
    d = names.length
  const index = (v: string) => names.indexOf(v)
  const blocks = [...items.values()].map((block) => block.map(index))
  const parents = Array.from({ length: d }, (): number[] => [])
  for (const [f, block] of blocks.entries()) for (const i of block) parents[i].push(p + f)
  for (const t of explicit.values())
    if (t.op === '~') {
      const i = index(t.lhs),
        j = index(t.rhs ?? '')
      if (parents[i].includes(j))
        throw new RangeError(
          tx(
            '同一载荷和回归路径不能重复指定',
            'A loading and a regression cannot specify the same path.',
          ),
        )
      parents[i].push(j)
    }
  const order = topology(parents)
  const rank = sequence(d)
  order.forEach((node, i) => (rank[node] = i))
  const starts = starting(sample, blocks, parents, false)
  // A factor without direct indicators has no score proxy. Zero paths would
  // give zero derivatives for all its effects at the initial solution.
  for (const [f, block] of blocks.entries()) {
    if (block.length) continue
    const children = sequence(latent.length, p).filter((i) => parents[i].includes(p + f))
    for (const i of children)
      starts.beta[i][p + f] = starts.proxy[i][children[0]] < 0 ? -0.65 : 0.65
  }
  const { initial, counts, free } = numbering()
  const given = new Map<number, number>()
  const parameters: Parameter[] = [],
    rows: SemTerm[] = [],
    used = new Set<string>()
  function add(base: SemTerm, kind: Parameter['kind'], i: number, j: number, value: number) {
    const position = key(base)
    const term = explicit.get(position) ?? base
    used.add(position)
    const { label, start, fixed } = term
    const id = fixed === undefined ? free(value, label) : -1
    if (id >= 0) {
      if (start !== undefined) {
        if (given.has(id) && given.get(id) !== start)
          throw new RangeError(
            tx('相等参数 {0} 的初值不一致', 'Conflicting starts for shared parameter {0}.', label),
          )
        given.set(id, start)
      }
    }
    const t = { kind, i, j, id, value: fixed ?? value, label }
    parameters.push(t)
    rows.push(term)
    return t
  }
  const loadings: Parameter[] = [],
    paths: Parameter[] = [],
    means: Parameter[] = [],
    covariances: Parameter[] = []
  const unit = model.scaling === 'variance'
  const seen = new Set<number>()
  for (const [f, block] of blocks.entries()) {
    const a = p + f
    const scale = unit ? Math.sqrt(starts.proxy[a][a]) : 1
    for (const [k, i] of block.entries()) {
      const base: SemTerm = { lhs: names[a], op: '=~', rhs: names[i] }
      if (!unit && k === 0) base.fixed = 1
      // A fully overlapping orthogonal factor cannot move from all-zero loadings.
      // Split the starting variance on the item's scale, respecting explicit starts.
      let initialLoading = seen.has(i) ? 0 : starts.load[i] * scale
      if (unit && model.orthogonal && parents[i].length > 1) {
        const sign = sample.cov[i][block[0]] < 0 ? -1 : 1
        initialLoading = sign * Math.sqrt(sample.cov[i][i]) * (seen.has(i) ? 0.35 : 0.55)
      }
      loadings.push(add(base, 'path', i, a, initialLoading))
      seen.add(i)
    }
  }
  for (const t of explicit.values())
    if (t.op === '~') {
      const i = index(t.lhs),
        j = index(t.rhs ?? '')
      paths.push(add(t, 'path', i, j, starts.beta[i][j]))
    }
  for (const [i, lhs] of names.entries()) {
    if (ordered && i < p) {
      for (const [j, cut] of sample.cuts[i].entries())
        add({ lhs, op: '|', rhs: 't' + (j + 1) }, 'cut', i, j, cut)
    } else {
      const variance: SemTerm = { lhs, op: '~~', rhs: lhs }
      if (unit && i >= p) variance.fixed = 1
      add(variance, 'residual', i, i, starts.psi[i])
    }
    const mean: SemTerm = { lhs, op: '~1' }
    if ((i < p && !ordered && meanStructure) || explicit.has(key(mean)))
      means.push(add(mean, 'mean', i, 0, starts.mu[i]))
  }
  if (!model.orthogonal)
    for (let i = p; i < d; i++)
      for (let j = i + 1; j < d; j++) {
        if (parents[i].length || parents[j].length) continue
        const denom = unit ? Math.sqrt(starts.proxy[i][i] * starts.proxy[j][j]) : 1
        covariances.push(
          add(
            { lhs: names[i], op: '~~', rhs: names[j] },
            'residual',
            i,
            j,
            starts.proxy[i][j] / denom,
          ),
        )
      }
  for (const [pos, t] of explicit)
    if (!used.has(pos)) {
      if (t.op !== '~~')
        throw new RangeError(
          tx('请检查 {0} 的阈值编号', 'Check the threshold number for {0}.', t.lhs),
        )
      covariances.push(add(t, 'residual', index(t.lhs), index(t.rhs ?? ''), 0))
    }
  for (const [id, value] of given) initial[id] = value
  checkParameters(parameters.length)
  const group: Design = {
    p,
    dimension: d,
    parameters,
    loadings,
    paths,
    means,
    covariances,
    cuts: sample.cuts,
    delta: ordered ? p : 0,
    orderedPaths: [...loadings, ...paths].toSorted((a, b) => rank[a.i] - rank[b.i] || a.j - b.j),
  }
  if (!ordered && !positive(subset(implied(group, initial).cov, sequence(p))))
    for (const t of covariances)
      if (t.id >= 0 && !given.has(t.id) && counts[t.id] === 1) initial[t.id] = 0
  const design: Model = { groups: [group], initial, k: initial.length, meanStructure }
  return { design, rows, names, mapping: constraints(model.constraints, design, given) }
}
