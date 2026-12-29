export * from './core/power.ts'

import { calculatePower, type PowerOptions } from './core/power.ts'
import { choice, checkpoint } from './validation.ts'

/**
 * Solve for power, minimum detectable effect or sample size.
 * Independent t tests and ANOVA return `n` per group.
 * 计算检验力、最小可检测效应量或样本量。独立样本 t 检验和方差分析的 `n` 为每组样本量。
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
