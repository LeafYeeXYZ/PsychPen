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
 * Solve for power, minimum detectable effect or sample size.
 * For independent t tests and ANOVA, `number`, `n` and `recruit` are per group.
 * In size mode, `loss` is the expected attrition percentage used to calculate `recruit`.
 *
 * 计算检验力、最小可检测效应量或样本量。独立样本 t 检验和方差分析的输入人数 `number`、
 * 样本量 `n` 和招募人数 `recruit` 均按每组计算。估算样本量时，按预计流失率 `loss`（百分数）计算招募人数。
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
