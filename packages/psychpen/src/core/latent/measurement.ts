import { tx } from '../../locale.ts'
import type { Factors } from '../../sem.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import type { Plan } from '../parallel/jobs.ts'
import { runSync } from '../parallel/sync.ts'
import { compareSemPlan, type SemFit, type SemMoments } from './advanced.ts'
import type { Estimator } from './data.ts'
import { specification, type SemModel, type SemTerm } from './specification.ts'
import { validity, validateResampling, type MeasurementValidity } from './validity.ts'

/**
 * Single-group measurement model with unit latent disturbance variances.
 *
 * 潜变量扰动方差固定为 1 的单组测量模型。
 */
export interface MeasurementOptions {
  /**
   * Correlated traits, second-order CFA, orthogonal bifactor, independent method factors
   * or correlated traits and correlated methods (MTMM). Methods are orthogonal to traits.
   *
   * 相关特质、二阶 CFA、正交双因子、独立方法因子或特质间及方法间各自相关的 MTMM。
   * 方法因子与特质因子正交。
   */
  kind: 'cfa' | 'secondOrder' | 'bifactor' | 'method' | 'mtmm'
  /**
   * Disjoint item sets by trait or specific factor. Use at least three sets for
   * second-order, bifactor and MTMM models and at least three items per specific factor.
   *
   * 按特质或特定因子分配题目，各组不重叠。二阶、双因子和 MTMM 模型至少三组，
   * 双因子模型每个特定因子至少三题。
   */
  factors: Factors
  /**
   * Name of the higher-order or general factor. Defaults to G.
   *
   * 二阶或一般因子的名称，默认为 G。
   */
  general?: string
  /**
   * Disjoint sets of at least three items per method. MTMM requires at least three
   * methods, all items assigned and every trait measured by each method.
   *
   * 每种方法至少三题，方法之间题目不重叠。MTMM 至少三种方法，须分配全部题目，
   * 每种方法都要测量每个特质。
   */
  methods?: Factors
  /**
   * Distinct item pairs with freely estimated residual covariances.
   *
   * 允许自由估计残差协方差的题目对，不能重复。
   */
  residuals?: readonly (readonly [string, string])[]
  /**
   * MLR by default. Use ML for sample moments or WLSMV for ordinal indicators.
   *
   * 默认为 MLR。样本矩使用 ML，有序指标使用 WLSMV。
   */
  estimator?: Estimator
  /**
   * Model name for reports and comparisons.
   *
   * 报告和比较中使用的模型名称。
   */
  name?: string
  /**
   * Resamples for 95% percentile intervals with individual records. Use 0 (default) or 100–10,000.
   *
   * 用原始记录计算 95% 百分位区间的重抽样次数，取 0（默认）或 100 至 10,000。
   */
  bootstrap?: number
  /**
   * Resampling seed from 0 to 2,147,483,647. Defaults to 2026.
   *
   * 重抽样种子，取 0 至 2,147,483,647，默认为 2026。
   */
  seed?: number
}

function blocks(value: Factors | undefined, min: number, size: number) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length < min ||
    Object.values(value).some(
      (v) =>
        !Array.isArray(v) || v.length < size || v.some((x) => typeof x !== 'string' || !x.trim()),
    )
  )
    throw new RangeError(
      tx(
        '请指定至少 {0} 组指标，每组至少 {1} 题',
        'Specify at least {0} sets of indicators with at least {1} items each.',
        min,
        size,
      ),
    )
  const items = Object.values(value).flat()
  uniqueVariables(items)
  return { names: Object.keys(value), items }
}

const fields = [
  'kind',
  'name',
  'estimator',
  'factors',
  'methods',
  'general',
  'residuals',
  'bootstrap',
  'seed',
]

/**
 * Expand a measurement design into a model for `fitSem` or `compareSem`.
 * Check local identification and admissibility after fitting.
 *
 * 将测量设计展开为 `fitSem` 或 `compareSem` 可用的模型。拟合后须检查局部识别和解的恰当性。
 *
 * @param options - Select the model kind and assign items to factors. For method factors or MTMM, also identify each method’s items.
 *
 * 选择模型类型，指定各因子的题目。使用方法因子或 MTMM 时还需指定各方法的题目。
 *
 * @returns A `SemModel` with the specified loadings and covariance structure.
 *
 * 包含指定载荷和协方差结构的 `SemModel`。
 */
export function measurementModel(options: MeasurementOptions): SemModel {
  if (!options || Object.keys(options).some((v) => !fields.includes(v)))
    throw new RangeError(tx('请检查测量模型字段', 'Check the measurement model fields.'))
  validateResampling(options)
  const { kind, factors, methods, general = 'G', residuals = [], estimator, name } = options
  const higher = kind === 'secondOrder' || kind === 'bifactor'
  const method = kind === 'method' || kind === 'mtmm'
  if (
    (!higher && !method && kind !== 'cfa') ||
    (!higher && options.general !== undefined) ||
    (!method && methods !== undefined) ||
    (higher && (typeof general !== 'string' || !general.trim()))
  )
    throw new RangeError(
      tx(
        '请检查模型类型、一般因子与方法因子设置',
        'Check the model type, general factor and method factors.',
      ),
    )
  const { names, items } = blocks(
    factors,
    higher || kind === 'mtmm' ? 3 : 1,
    kind === 'bifactor' ? 3 : 2,
  )
  if (names.length === 1 && items.length < 3)
    throw new RangeError(tx('单因子至少需要三题', 'A single factor needs at least three items.'))
  const indicators = new Set(items)
  let loadings = factors
  const terms: SemTerm[] = []
  if (!Array.isArray(residuals)) throw new RangeError(tx('请指定题目对', 'Specify item pairs.'))
  for (const pair of residuals) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      pair[0] === pair[1] ||
      !pair.every((v) => indicators.has(v))
    )
      throw new RangeError(
        tx(
          '请为残差协方差选择两道不同的题目',
          'Choose two distinct items for each residual covariance.',
        ),
      )
    terms.push({ lhs: pair[0], op: '~~', rhs: pair[1] })
  }
  if (higher) {
    uniqueVariables([...names, general])
    if (kind === 'secondOrder') for (const lhs of names) terms.push({ lhs, op: '~', rhs: general })
    loadings = { ...factors, [general]: kind === 'bifactor' ? items : [] }
  }
  if (method) {
    const design = blocks(methods, kind === 'mtmm' ? 3 : 1, 3)
    uniqueVariables([...names, ...design.names])
    if (design.items.some((v) => !indicators.has(v)))
      throw new RangeError(
        tx('方法因子的题目须先分配给特质', 'Assign method indicators to traits first.'),
      )
    if (
      kind === 'mtmm' &&
      (items.length !== design.items.length ||
        Object.values(methods ?? {}).some((set) =>
          Object.values(factors).some((trait) => !trait.some((v) => set.includes(v))),
        ))
    )
      throw new RangeError(
        tx(
          'MTMM 须覆盖全部题目和每个特质与方法的组合',
          'MTMM requires every item and each trait–method combination.',
        ),
      )
    loadings = { ...factors, ...methods }
    for (const group of [names, ...(kind === 'mtmm' ? [design.names] : [])])
      for (const [i, lhs] of group.entries())
        for (const rhs of group.slice(i + 1)) terms.push({ lhs, op: '~~', rhs })
  }
  const model: SemModel = {
    name: name ?? kind,
    estimator,
    factors: loadings,
    scaling: 'variance',
    orthogonal: kind !== 'cfa',
    terms,
  }
  specification(model)
  return model
}

/**
 * Measurement design, estimated model and applicable score diagnostics.
 *
 * 测量设计、拟合结果与适用的得分诊断。
 */
export interface MeasurementFit {
  /**
   * Expanded specification for replication or comparison.
   *
   * 用于复现或模型比较的展开设定。
   */
  model: SemModel
  /**
   * Parameter estimates, fit statistics and diagnostics.
   *
   * 参数估计、拟合指标和模型诊断。
   */
  fit: SemFit
  /**
   * Reliability and validity indices. Unavailable for improper or locally unidentified fits.
   *
   * 信效度指标。解不恰当或模型局部未识别时不可用。
   */
  validity: MeasurementValidity | undefined
}

export function* measurementPlan(
  data: readonly Observation[] | SemMoments,
  options: MeasurementOptions,
  progress?: (message: string) => void,
): Plan<MeasurementFit> {
  const model = measurementModel(options)
  const {
    models: [fit],
  } = yield* compareSemPlan(data, [model])
  return { model, fit, validity: yield* validity(data, options, model, fit, progress) }
}

/**
 * Fit a single-group measurement model and assess score quality.
 *
 * 拟合单组测量模型并评估分数质量。
 *
 * @param data - Complete cases or ML sample moments. Bootstrap intervals require individual records.
 *
 * 完整记录或 ML 样本矩。Bootstrap 区间需要个体原始记录。
 *
 * @param options - Measurement design, estimator and optional resampling settings.
 *
 * 测量设计、估计方法和可选的重抽样设置。
 *
 * @returns The model and fit. For proper, locally identified solutions, `validity` gives total and
 * subscale reliability, factor quality and applicable validity indices.
 *
 * 模型及拟合结果。解恰当且局部识别时，`validity` 给出总分和分量表信度、因子测量质量及适用的效度指标。
 */
export function fitMeasurement(
  data: readonly Observation[] | SemMoments,
  options: MeasurementOptions,
): MeasurementFit {
  return runSync(measurementPlan(data, options))
}
