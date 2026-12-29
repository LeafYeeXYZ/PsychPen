import { tx } from '../../locale.ts'
import type { Compute } from '../compute.ts'
import { bootstrap } from './bootstrap.ts'
import { standardize, type CfaInput, type SemInput, type LatentInput } from './data.ts'
import { likelihoodDifference } from './measures.ts'
import { fitNormal, normalContext, type ModelFit } from './normal.ts'
import { ordinalSampleGpu } from './ordinalSample.ts'
import { coefficients, meanDifferences, measurementQuality, pathResults } from './results.ts'
import { fitOrdinal, ordinalContext, ordinalDifference } from './weighted.ts'

export type { CfaInput, SemInput, LatentInput } from './data.ts'
/** @inline */
type Progress = (label: string) => void
type Fit = ReturnType<typeof fitNormal> | ReturnType<typeof fitOrdinal>
type Context = ReturnType<typeof ordinalContext>
function prepare(input: LatentInput, context?: Context) {
  const data = context?.data ?? standardize(input)
  if (input.estimator === 'WLSMV') {
    const ctx = context ?? ordinalContext(data)
    return {
      data,
      samples: ctx.samples,
      fit: (model: LatentInput, step = 0): Fit => fitOrdinal(model, ctx, step),
    }
  }
  const ctx = normalContext(data, input.estimator === 'MLR')
  return {
    data,
    samples: ctx.samples,
    fit: (model: LatentInput, step = 0): Fit => fitNormal(model, ctx, step),
  }
}

function optional<T>(run: () => T) {
  try {
    return run()
  } catch (error) {
    if (!(error instanceof Error) || error instanceof TypeError || error instanceof ReferenceError)
      throw error
    return undefined
  }
}
function comparison(first: Fit, next: Fit) {
  if ('deltas' in first && 'deltas' in next) return ordinalDifference(first, next)
  return likelihoodDifference(first.test, next.test)
}
function row(fit?: ModelFit) {
  return fit ? [fit.proper ? 2 : 1, ...fit.stats] : [0, ...Array<number>(11).fill(NaN)]
}

function cfa(input: CfaInput, progress: Progress, context?: Context) {
  if (input.meanStructure !== undefined) {
    if (typeof input.meanStructure !== 'boolean' || input.estimator === 'WLSMV')
      throw new RangeError(
        tx(
          '均值结构仅适用于 ML 或 MLR，请指定布尔值',
          'Use a boolean meanStructure only with ML or MLR.',
        ),
      )
    if (!input.meanStructure && (input.fiml || input.groups.length > 1))
      throw new RangeError(
        tx('多组 CFA 和 FIML 需要均值结构', 'Multigroup CFA and FIML require a mean structure.'),
      )
  }
  const { data, samples, fit } = prepare(input, context)
  const target = fit(input)
  const { loadings, covariances } = coefficients(target, data, true)
  const quality = measurementQuality(target, input.sizes, samples, loadings)
  const steps: { level: number; fit: number[]; diff: number[] }[] = []
  let single: number[] | undefined
  if (input.compare && input.sizes.length > 1) {
    progress(tx('拟合单因子竞争模型', 'Fitting the one-factor alternative'))
    single = row(optional(() => fit({ ...input, sizes: [data.p] })))
  }
  let previous = target,
    means: number[][] = [],
    unstable = false
  for (const level of input.steps) {
    progress(
      tx(
        '检验测量等价性 {0} / {1}',
        'Testing measurement invariance {0} / {1}',
        level,
        input.steps.at(-1),
      ),
    )
    const next = optional(() => fit(input, level))
    const diff = next ? optional(() => comparison(previous, next)) : undefined
    steps.push({ level, fit: row(next), diff: diff ?? [NaN, NaN, NaN] })
    if (!next) break
    if (level === (input.estimator === 'WLSMV' ? 3 : 2)) {
      means = meanDifferences(next, data)
      // Sparse binary anchors can leave the scale weakly identified outside the reference group.
      unstable = input.estimator === 'WLSMV' && means.some((r) => r[3] > 10)
    }
    previous = next
  }
  return {
    n: samples.map((s) => s.n),
    fit: row(target),
    loadings,
    correlations: covariances,
    ...quality,
    single,
    steps,
    means,
    unstable,
  }
}

function sem(input: SemInput, progress: Progress, context?: Context) {
  const { data, samples, fit } = prepare(input, context)
  const target = fit(input)
  if (!target.proper)
    throw new Error(
      tx(
        '结构模型出现不恰当解，请检查负方差、强相关和模型设定',
        'Improper solution. Check for negative variances, high correlations or model misspecification',
      ),
    )
  const result = pathResults(input, target, data)
  const measurement = coefficients(target, data, false)
  let lrt: number[] | undefined
  if (samples.length > 1) {
    progress(tx('检验组间路径差异', 'Testing path differences across groups'))
    const equal = optional(() => fit(input, 1))
    if (equal?.proper) lrt = optional(() => comparison(target, equal))
  }
  const boot = input.B ? bootstrap(input, data, target, progress) : undefined
  return {
    n: samples.map((s) => s.n),
    fit: target.stats,
    ...measurement,
    ...result,
    lrt: lrt ?? [NaN, NaN, NaN],
    boot,
  }
}

/** @useDeclaredType */
export type CfaResult = ReturnType<typeof cfa>
/** @useDeclaredType */
export type SemResult = ReturnType<typeof sem>
export function latentModel(input: CfaInput, progress?: Progress): CfaResult
export function latentModel(input: SemInput, progress?: Progress): SemResult
export function latentModel(input: LatentInput, progress?: Progress): CfaResult | SemResult
export function latentModel(input: LatentInput, progress: Progress = () => {}) {
  progress(
    input.estimator === 'WLSMV'
      ? tx('估计阈值与有序题相关', 'Estimating thresholds and ordinal correlations')
      : tx('估计模型与样本矩', 'Estimating the model and sample moments'),
  )
  return input.kind === 'cfa' ? cfa(input, progress) : sem(input, progress)
}

/**
 * Use asynchronous integer Gram products for WLSMV. Other estimators use `latentModel`.
 * WLSMV 采用异步整数运算计算格拉姆矩阵。其他估计方法调用 `latentModel`。
 */
export async function acceleratedOrdinal(
  input: LatentInput,
  compute: Compute,
  progress: Progress = () => {},
) {
  if (input.estimator !== 'WLSMV') return latentModel(input, progress)
  const data = standardize(input)
  const samples = []
  for (const cols of data.data) {
    progress(tx('估计阈值与有序题相关', 'Estimating thresholds and ordinal correlations'))
    samples.push(await ordinalSampleGpu(cols, data.ordinal, data.data.length, compute))
  }
  const context = ordinalContext(data, samples)
  return input.kind === 'cfa' ? cfa(input, progress, context) : sem(input, progress, context)
}
