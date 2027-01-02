/**
 * Calculate sample size, statistical power or the minimum detectable effect for a study design.
 *
 * 按研究设计计算样本量、统计检验力或最小可检出效应量。
 *
 * @module power
 */

export { calculatePower, type PowerOptions } from './core/power.ts'

import { calculatePower, type PowerOptions } from './core/power.ts'
import { choice, checkpoint } from './validation.ts'

/**
 * Calculate minimum sample size, power or minimum detectable effect.
 * For independent t tests and ANOVA, `number`, `n` and `recruit` are per group.
 * In size mode, `loss` is the expected attrition percentage used to calculate `recruit`.
 *
 * 计算最小样本量、检验力或最小可检出效应量。
 * 独立样本 t 检验和方差分析的输入人数 `number`、样本量 `n` 和招募人数 `recruit` 均按每组计算。
 * 估算样本量时，按预计流失率 `loss`（百分数）计算招募人数。
 *
 * @param options - Specify the design (`kind`) and significance level (`alpha`) for every `mode`.
 * Use `'size'` with `effect` and `target` for minimum sample size, `'power'` with `effect` and `number`
 * for power, or `'sensitivity'` with `target` and `number` for the minimum detectable effect.
 *
 * 各模式均须指定研究设计 `kind` 和显著性水平 `alpha`。用 `'size'` 配合 `effect` 和 `target` 求最小样本量，
 * 用 `'power'` 配合 `effect` 和 `number` 求检验力，用 `'sensitivity'` 配合 `target` 和 `number` 求最小可检出效应量。
 */
export async function power(options: PowerOptions) {
  choice(options.kind, ['independent', 'paired', 'one', 'correlation', 'anova', 'regression'])
  choice(options.mode, ['size', 'power', 'sensitivity'])
  if (options.alternative !== undefined) choice(options.alternative, ['two', 'one'])
  const result = await calculatePower(options, checkpoint)
  return {
    n: result.n,
    groups: result.k,
    effect: result.e,
    power: result.p,
    recruit: result.recruit,
    loss: result.loss,
  }
}

export {
  tTestPower,
  tTestObservation,
  tDensity,
  drawT,
  type TTestDesign,
} from './core/hypothesis.ts'
