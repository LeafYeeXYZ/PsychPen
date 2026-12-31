import { tx } from '../../locale.ts'
import { checkAlpha, choice, columns } from '../../validation.ts'
import { betaCritical, betaTail, betaWeight } from '../distribution/utils.ts'
import { alternatives, type Alternative } from '../ttest/inference.ts'

function exactP(x: number, n: number, p: number, alternative: Alternative) {
  if (p === 0) return Number(x === 0 || alternative === 'less')
  if (p === 1) return Number(x === n || alternative === 'greater')
  const odds = p / (1 - p)
  const left = (k: number) => (k < 0 ? 0 : k === n ? 1 : betaTail(k + 1, n - k, odds))
  const right = (k: number) => (k > n ? 0 : k === 0 ? 1 : betaTail(n - k + 1, k, 1 / odds))
  if (alternative === 'less') return left(x)
  if (alternative === 'greater') return right(x)
  if (p === 0.5) return Math.abs(2 * x - n) <= 1 ? 1 : 2 * left(Math.min(x, n - x))

  // The mass is monotone on either side of the mode. Search the opposite tail
  // for outcomes no more probable than x, allowing roundoff at equal masses.
  const mode = Math.min(n, Math.floor((n + 1) * p))
  if (x === mode) return 1
  const mass = (k: number) =>
    k === 0 ? Math.exp(n * Math.log1p(-p)) : betaWeight(k, n - k + 1, odds) / (k * (1 - p))
  const cutoff = mass(x) * (1 + 64 * Number.EPSILON)
  if (mass(mode) <= cutoff) return 1
  const lower = x < mode
  let inside = mode,
    outside = lower ? n + 1 : -1
  while (Math.abs(outside - inside) > 1) {
    const mid = inside + Math.trunc((outside - inside) / 2)
    if (mass(mid) <= cutoff) outside = mid
    else inside = mid
  }
  return Math.min(1, lower ? left(x) + right(outside) : left(outside) + right(x))
}

/**
 * Compare the observed success proportion with a null probability (default 0.5) by an exact binomial test. The two-sided
 * test sums outcomes no more likely than the observed count. The Clopper–Pearson
 * interval follows the alternative and defaults to 95% confidence.
 *
 * 用精确二项检验比较观测成功比例与假设概率（默认 0.5）。双侧检验累加概率不大于观测结果的各项概率。
 * Clopper–Pearson 区间与检验方向一致，默认置信水平为 95%。
 */
export function binomialTest(
  successes: number,
  n: number,
  probability = 0.5,
  alternative: Alternative = 'two.sided',
  alpha = 0.05,
) {
  if (
    !Number.isSafeInteger(n) ||
    n < 1 ||
    !Number.isSafeInteger(successes) ||
    successes < 0 ||
    successes > n
  )
    throw new RangeError(
      tx(
        '总次数须为正整数，成功次数须为 0 到总次数之间的整数',
        'Use a positive integer total and an integer success count from zero to the total.',
      ),
    )
  if (!(probability >= 0 && probability <= 1) || !Number.isFinite(probability))
    throw new RangeError(
      tx('假设比例须在 0 到 1 之间', 'The null proportion must be between 0 and 1.'),
    )
  choice(alternative, alternatives)
  checkAlpha(alpha)
  const tail = alternative === 'two.sided' ? alpha / 2 : alpha
  const failures = n - successes
  const lo =
    !successes || alternative === 'less' ? 0 : 1 / (1 + betaCritical(tail, failures + 1, successes))
  const hi =
    !failures || alternative === 'greater'
      ? 1
      : 1 / (1 + 1 / betaCritical(tail, successes + 1, failures))
  const ci: [number, number] = [lo, hi]
  return {
    successes,
    n,
    proportion: successes / n,
    p: exactP(successes, n, probability, alternative),
    ci,
  }
}

/**
 * Count positive, negative and zero differences between `x` and a constant (default 0) or a paired column.
 * `test` checks whether a nonzero difference is positive with probability 0.5. With only ties, `test` is `null`.
 *
 * 将 `x` 与常数（默认 0）或配对列比较，统计正、负和零差值的个数。
 * `test` 检验非零差值为正的概率是否为 0.5。差值全为零时，`test` 为 `null`。
 */
export function signTest(
  x: number[],
  reference: number | number[] = 0,
  alternative: Alternative = 'two.sided',
  alpha = 0.05,
) {
  if (typeof reference === 'number') columns([x])
  else columns([x, reference])
  if (typeof reference === 'number' && !Number.isFinite(reference))
    throw new RangeError(tx('检验值须为有限数值', 'Use a finite test value.'))
  let positive = 0,
    negative = 0
  for (let i = 0; i < x.length; i++) {
    const y = typeof reference === 'number' ? reference : reference[i]
    if (x[i] > y) positive++
    else if (x[i] < y) negative++
  }
  const n = positive + negative
  if (!n) {
    choice(alternative, alternatives)
    checkAlpha(alpha)
  }
  return {
    positive,
    negative,
    ties: x.length - n,
    test: n ? binomialTest(positive, n, 0.5, alternative, alpha) : null,
  }
}

/**
 * Exact event proportion, p-value and interval.
 *
 * 目标事件比例、精确 p 值和置信区间。
 */
export type BinomialTestResult = ReturnType<typeof binomialTest>

/**
 * Sign counts and the test on nonzero differences.
 *
 * 符号计数与非零差值的检验结果。
 */
export type SignTestResult = ReturnType<typeof signTest>
