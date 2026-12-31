import { tx } from '../../locale.ts'
import { resample } from '../parallel/resample.ts'
import { runSync } from '../parallel/sync.ts'
import { type Bootstrap, center, type Progress, regressions, summary } from './fit.ts'
import { rowSampler } from './sample.ts'

/**
 * Data and resampling settings for a moderated mediation model.
 *
 * 有调节的中介模型所需的数据与重抽样设置。
 *
 * @interface
 */
export type ConditionalJob = Bootstrap & {
  /**
   * Use `true` for moderation of X → M and `false` for M → Y.
   *
   * 设为 `true` 时调节 X → M 路径，设为 `false` 时调节 M → Y 路径。
   */
  first: boolean
  /**
   * Moderator values for simple slopes and indirect effects. Use the same coding as the W column.
   *
   * 计算简单斜率和条件间接效应时所用的调节变量取值，编码须与 W 列一致。
   */
  probes: number[]
}

/**
 * Fit the mediator and outcome regressions and bootstrap conditional indirect effects.
 * `a` and `b` give the M and Y regressions, respectively, with the intercept first.
 * Each row lists the coefficient, SE, t statistic, two-sided p-value, R² and residual degrees
 * of freedom. `used` counts valid resamples.
 *
 * 拟合中介变量和因变量的回归模型，用重抽样估计条件间接效应的置信区间。
 * `a` 和 `b` 分别给出 M 和 Y 的回归结果，首行为截距。每行依次列出回归系数、标准误、
 * t 统计量、双侧 p 值、R² 和残差自由度。`used` 为有效重抽样次数。
 *
 * @param job - Aligned data, moderation stage, probe values and resampling settings.
 *
 * 按行对齐的数据、调节阶段、探查点和重抽样设置。
 *
 * @param progress - Receives the number of attempts so far and the requested count.
 *
 * 每次重抽样后接收已尝试次数和计划次数。
 *
 * @returns `effects` lists the index of moderated mediation, the direct effect, all simple slopes
 * and then all indirect effects in probe order. Each row gives the estimate, bootstrap SE
 * and lower and upper bounds of the 95% percentile interval.
 *
 * `effects` 依次列出有调节的中介指数、直接效应、各探查点的简单斜率和各探查点的间接效应。
 * 每行依次为估计值、重抽样标准误和 95% 百分位置信区间的下限与上限。
 */
export function conditional(job: ConditionalJob, progress?: Progress) {
  return runSync(conditionalPlan(job, progress))
}

export function conditionalTask({
  columns,
  first,
  probes,
}: Pick<ConditionalJob, 'columns' | 'first' | 'probes'>) {
  const [x, m, y, w, ...controls] = columns
  const n = x.length
  const xc = new Float64Array(n),
    mc = new Float64Array(n)
  center(x, xc)
  center(m, mc)
  const interaction = w.map((v, i) => v * (first ? xc[i] : mc[i]))
  const left = regressions([xc, ...(first ? [w, interaction] : []), ...controls, m])
  const right = regressions([xc, mc, ...(first ? [] : [w, interaction]), ...controls, y])
  function effects() {
    const u = left.slopes()
    const v = right.slopes()
    const main = first ? u[0] : v[1]
    const modifier = first ? u[2] : v[3]
    const other = first ? v[1] : u[0]
    const slopes = probes.map((level) => main + modifier * level)
    return [modifier * other, v[0], ...slopes, ...slopes.map((s) => s * other)]
  }

  const evaluate = (idx: Uint32Array) => (left.fit(idx) && right.fit(idx) ? effects() : undefined)
  return { left, right, effects, evaluate, width: 2 + 2 * probes.length }
}

export function* conditionalPlan(
  { columns, first, probes, B, seed }: ConditionalJob,
  progress?: Progress,
) {
  const model = { kind: 'conditional' as const, columns, first, probes }
  const { left, right, effects, evaluate } = conditionalTask(model)
  const a = left.fit() && left.coefficients()
  const b = right.fit() && right.coefficients()
  if (!a || !b || [...a, ...b].some((r) => !r.every(Number.isFinite)))
    throw new Error(
      tx(
        '调节中介拟合失败，请检查共线性、组内样本量与变量是否有变异',
        'Moderated mediation failed. Check collinearity, group sizes and variation',
      ),
    )

  const point = effects()
  const draws = point.map(() => new Float64Array(B))

  const { used } = yield* resample(
    model,
    evaluate,
    rowSampler(seed),
    draws,
    B,
    progress && ((_, attempt) => progress(attempt, B)),
  )
  if (used < 0.9 * B)
    throw new Error(
      tx(
        '仅 {0} / {1} 次重抽样可估计，少于 90%。请检查稀疏组别或共线性',
        'Only {0} of {1} bootstrap samples were valid (below 90%). Check sparse groups and collinearity',
        used,
        B,
      ),
    )
  const estimates = point.map((value, i) => summary(value, draws[i].subarray(0, used)))
  return { a, b, used, effects: estimates }
}
