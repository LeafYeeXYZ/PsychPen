import { tx } from '../../locale.ts'
import { countTotal } from '../../validation.ts'
import { p2z } from '../distribution/z.ts'

/**
 * Trial counts for a yes/no detection task.
 *
 * 是非判断任务的试次频数。
 */
export interface SignalDetectionCounts {
  /**
   * Yes responses with a signal.
   *
   * 有信号且回答有的次数。
   */
  hits: number
  /**
   * No responses with a signal.
   *
   * 有信号却回答无的次数。
   */
  misses: number
  /**
   * Yes responses without a signal.
   *
   * 无信号却回答有的次数。
   */
  falseAlarms: number
  /**
   * No responses without a signal.
   *
   * 无信号且回答无的次数。
   */
  correctRejections: number
}

/**
 * Use the half-trial rule at the endpoints, add 0.5 to every cell, or leave rates unchanged.
 *
 * 只校正极端比例（半个试次）、各格频数加 0.5，或不校正。
 */
export type SignalDetectionCorrection = 'extreme' | 'loglinear' | 'none'

/**
 * Observed rates and equal-variance Gaussian indices. Without correction, an extreme rate leaves all three indices undefined.
 *
 * 观测四率及等方差正态模型指标。存在极端比例且不校正时，三个指标均为 undefined。
 */
export interface SignalDetectionResult {
  /**
   * Proportion of hits among signal trials.
   *
   * 有信号试次中的击中率。
   */
  hitRate: number
  /**
   * Proportion of misses among signal trials.
   *
   * 有信号试次中的漏报率。
   */
  missRate: number
  /**
   * Proportion of false alarms among noise trials.
   *
   * 无信号试次中的虚报率。
   */
  falseAlarmRate: number
  /**
   * Proportion of correct rejections among noise trials.
   *
   * 无信号试次中的正确拒绝率。
   */
  correctRejectionRate: number
  /**
   * Sensitivity in standard deviation units.
   *
   * 辨别力 d′，以标准差为单位。
   */
  dPrime: number | undefined
  /**
   * Criterion relative to the midpoint between distributions. Positive values indicate conservative responding.
   *
   * 判断标准相对于两分布中点的位置。正值表示反应偏保守。
   */
  c: number | undefined
  /**
   * Signal-to-noise likelihood ratio at the criterion.
   *
   * 判断标准处信号分布与噪声分布的似然比。
   */
  beta: number | undefined
}

function score(yes: number, no: number, correction: SignalDetectionCorrection) {
  // Use the smaller tail directly so large counts cannot round a corrected rate to one.
  const tail = Math.min(yes, no)
  const n = yes + no
  const p = correction === 'loglinear' ? (tail + 0.5) / (n + 1) : (tail || 0.5) / n
  return yes > no && p < 0.5 ? -p2z(p) : p2z(p)
}

/**
 * Estimate sensitivity and response bias in a yes/no task with an equal-variance Gaussian model.
 *
 * 用等方差正态模型估计是非判断任务中的辨别力与反应偏向。
 *
 * @param counts - Nonnegative integers with a safe total. Both signal and noise trials are required.
 *
 * 非负整数频数，总数须为安全整数。有信号和无信号的试次均须存在。
 * @param correction - Defaults to `extreme`, replacing 0 and 1 by 0.5/N and 1 − 0.5/N for the corresponding trial total N.
 * `loglinear` adds 0.5 to all four counts. `none` leaves rates unchanged.
 *
 * 默认 `extreme`，用相应类别的试次总数 N 将 0 和 1 替换为 0.5/N 和 1 − 0.5/N。
 * `loglinear` 将四格频数各加 0.5，`none` 不校正。
 * @returns Observed rates and indices d′, c and β. Correction affects only the indices.
 *
 * 观测四率及 d′、c、β。校正只影响后三项。
 * @throws RangeError for invalid counts or an unknown correction.
 *
 * 频数或校正方式无效时抛出 RangeError。
 */
export function signalDetection(
  { hits, misses, falseAlarms, correctRejections }: SignalDetectionCounts,
  correction: SignalDetectionCorrection = 'extreme',
): SignalDetectionResult {
  countTotal([hits, misses, falseAlarms, correctRejections])
  const signal = hits + misses
  const noise = falseAlarms + correctRejections
  if (!signal || !noise)
    throw new RangeError(
      tx('有信号和无信号的试次均须存在', 'Both signal and noise trials are required.'),
    )
  if (correction !== 'extreme' && correction !== 'loglinear' && correction !== 'none')
    throw new RangeError(tx('请选择有效的比例校正方式', 'Choose a valid rate correction.'))
  const rates = {
    hitRate: hits / signal,
    missRate: misses / signal,
    falseAlarmRate: falseAlarms / noise,
    correctRejectionRate: correctRejections / noise,
  }
  if (correction === 'none' && !(hits && misses && falseAlarms && correctRejections))
    return { ...rates, dPrime: undefined, c: undefined, beta: undefined }
  const h = score(hits, misses, correction)
  const f = score(falseAlarms, correctRejections, correction)
  const dPrime = h - f
  const c = h === -f ? 0 : -(h + f) / 2
  return { ...rates, dPrime, c, beta: Math.exp(dPrime * c) }
}
