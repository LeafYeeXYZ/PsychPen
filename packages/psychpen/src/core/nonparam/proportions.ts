import { tx } from '../../locale.ts'
import { checkAlpha, choice, countTotal } from '../../validation.ts'
import { p2z, z2p } from '../distribution/z.ts'
import { alternatives, type Alternative } from '../ttest/inference.ts'

/**
 * Defaults to a two-sided test with 95% confidence and Yates’ continuity correction.
 *
 * 默认采用双侧检验、95% 置信水平和 Yates 连续性校正。
 */
export type TwoProportionOptions = {
  /**
   * Test direction for the first proportion minus the second. Defaults to a two-sided test.
   *
   * 按第一组比例减第二组比例确定检验方向，默认为双侧。
   */
  alternative?: Alternative
  /**
   * Significance level in (0, 1) for the confidence interval. Defaults to 0.05.
   *
   * 计算置信区间所用的显著性水平，取值在 (0, 1) 内，默认为 0.05。
   */
  alpha?: number
  /**
   * Apply Yates’ continuity correction to the test and interval by default.
   *
   * 默认对检验和置信区间使用 Yates 连续性校正。
   */
  correct?: boolean
}

/**
 * Compare two independent event rates. Each count must be between zero and its group total.
 * The difference and its confidence limits use the first proportion minus the second.
 * Both outcomes must occur in the combined sample.
 *
 * 比较两个独立组的事件比例。事件次数须在 0 与各组总次数之间。
 * 比例差及其置信区间按第一组减第二组计算。合并两组后须同时有事件和非事件。
 */
export function twoProportionTest(
  successes: readonly [number, number],
  totals: readonly [number, number],
  { alternative = 'two.sided', alpha = 0.05, correct = true }: TwoProportionOptions = {},
) {
  choice(alternative, alternatives)
  checkAlpha(alpha)
  if (typeof correct !== 'boolean')
    throw new TypeError(tx('请指定是否做连续性校正', 'Use a boolean for continuity correction.'))
  if (
    successes.length !== 2 ||
    totals.length !== 2 ||
    totals.some((v) => v <= 0) ||
    successes.some((v, i) => !Number.isSafeInteger(v) || v < 0 || v > totals[i])
  )
    throw new RangeError(
      tx(
        '请为两组分别提供正整数总次数和不超过总次数的非负整数事件次数',
        'Supply two positive integer totals and integer event counts between zero and each total.',
      ),
    )
  const [a, b] = successes
  const [n, m] = totals
  const total = countTotal([n, m])
  const events = a + b,
    other = total - events
  if (!events || !other)
    throw new RangeError(
      tx(
        '合并两组后须同时有事件和非事件',
        'The pooled sample must contain both events and non-events.',
      ),
    )

  // An exact cross product preserves the sign of very small differences in large count tables.
  const product = n * m
  const numerator = Number.isSafeInteger(product)
    ? a * m - b * n
    : Number(BigInt(a) * BigInt(m) - BigInt(b) * BigInt(n))
  const difference = numerator / product
  const correction = correct ? Math.min(Math.abs(numerator), total / 2) : 0
  const z =
    Math.sign(numerator) *
    (Math.abs(numerator) - correction) *
    Math.sqrt(total / (events * other * product))
  const p =
    alternative === 'two.sided' ? 2 * z2p(-Math.abs(z)) : z2p(alternative === 'less' ? z : -z)
  const proportions: [number, number] = [a / n, b / m]
  const se = Math.sqrt((proportions[0] * ((n - a) / n)) / n + (proportions[1] * ((m - b) / m)) / m)
  const width = correction / product - p2z(alternative === 'two.sided' ? alpha / 2 : alpha) * se
  const ci: [number, number] = [
    alternative === 'less' ? -1 : Math.max(-1, difference - width),
    alternative === 'greater' ? 1 : Math.min(1, difference + width),
  ]
  const minExpected = (Math.min(n, m) * Math.min(events, other)) / total
  return {
    proportions,
    difference,
    chiSquare: z * z,
    z,
    p,
    ci,
    minExpected,
    correction: correction / total,
  }
}

/**
 * Proportion difference, test statistics and confidence limits.
 *
 * 比例差、检验统计量和置信限。
 */
export type TwoProportionResult = ReturnType<typeof twoProportionTest>
