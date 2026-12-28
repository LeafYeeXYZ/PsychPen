export * from './core/power.ts'

import { calculatePower, type PowerOptions } from './core/power.ts'
import { checkpoint } from './validation.ts'

/** Solve for power, sensitivity or sample size. Independent tests and ANOVA return per-group n. */
export async function power(options: PowerOptions) {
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
