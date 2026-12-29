import { tx } from '../locale.ts'
import { noncentralPower } from './distribution/noncentral.ts'
import { p2t } from './distribution/t.ts'
import { z2p } from './distribution/z.ts'
import type { Checkpoint } from './qr.ts'

export interface PowerOptions {
  kind: 'independent' | 'paired' | 'one' | 'correlation' | 'anova' | 'regression'
  mode: 'size' | 'power' | 'sensitivity'
  alpha: number
  target?: number
  effect?: number
  number?: number
  groups?: number
  tested?: number
  predictors?: number
  alternative?: 'two' | 'one'
  loss?: number
}
const integer = (v: number | undefined, min: number, max: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

export async function calculatePower(v: PowerOptions, pause: Checkpoint) {
  const { kind, mode, alpha, target, number, effect, groups, tested, predictors } = v
  if (
    !(alpha > 0 && alpha < 1) ||
    (mode !== 'power' && !(typeof target === 'number' && target > alpha && target < 1))
  )
    throw new Error(tx('请确保 0 < α < 目标检验力 < 1', 'Use 0 < α < target power < 1'))
  if (mode !== 'size' && !integer(number, 2, 1e6))
    throw new Error(tx('请指定有效样本量', 'Enter a valid sample size'))
  if (
    mode !== 'sensitivity' &&
    !(
      typeof effect === 'number' &&
      effect > 0 &&
      effect <= (kind === 'correlation' ? 1 - 1e-12 : 100)
    )
  )
    throw new Error(
      tx(
        '效应量应为正数，相关强度须小于 1',
        'Use a positive effect size and a correlation magnitude below 1',
      ),
    )
  if (kind === 'anova' && !integer(groups, 2, 100))
    throw new Error(tx('请填写 2 至 100 的组数', 'Enter 2–100 groups'))
  if (
    kind === 'regression' &&
    (!integer(predictors, 1, 500) || !integer(tested, 1, predictors ?? 0))
  )
    throw new Error(
      tx(
        '新加入的预测变量数须介于 1 和完整模型的预测变量数之间',
        'The number of added predictors must be between 1 and the total number of predictors',
      ),
    )
  const loss = mode === 'size' ? (v.loss ?? 0) : 0
  if (!(loss >= 0 && loss < 100))
    throw new Error(
      tx('流失率应介于 0 和 100% 之间', 'Enter an attrition rate from 0% to under 100%'),
    )
  const ftest = kind === 'anova' || kind === 'regression'
  const twoSided = ftest || v.alternative !== 'one'

  const k = kind === 'independent' ? 2 : kind === 'anova' ? (groups ?? 2) : 1
  const min = kind === 'correlation' ? 4 : kind === 'regression' ? (predictors ?? 1) + 2 : 2
  const goal = target ?? 0.8
  let n = number ?? min,
    e = effect ?? 0.3
  function at(size: number) {
    if (kind === 'correlation') {
      // asinh(t / √df) equals atanh(r_crit) without rounding an extreme critical correlation to 1.
      const critical = Math.asinh(p2t(alpha, size - 2, twoSided) / Math.sqrt(size - 2))
      const scale = Math.sqrt(size - 3)
      return (r: number) => {
        if (r === 0) return alpha
        const mean = Math.atanh(r) + r / (2 * (size - 1))
        return z2p((mean - critical) * scale) + (twoSided ? z2p((-mean - critical) * scale) : 0)
      }
    }
    const regression = kind === 'regression'
    const df1 = regression ? (tested ?? 1) : k - 1
    const df2 = regression ? size - (predictors ?? 1) - 1 : k * (size - 1)
    const power = noncentralPower(alpha, ftest ? df1 : 1, df2, !twoSided)
    if (regression) return (f2: number) => power(size * f2)
    if (kind === 'anova') return (f: number) => power(k * size * f * f)
    return (d: number) => power((size * d * d) / k)
  }
  await pause()
  if (mode === 'size') {
    let lo = min - 1,
      hi = min
    while (at(hi)(e) < goal) {
      if (hi === 1e6)
        throw Error(
          tx(
            '所需样本量超过 100 万，请核对参数',
            'Required sample size exceeds one million. Check the settings',
          ),
        )
      lo = hi
      hi = Math.min(hi * 2, 1e6)
      await pause()
    }
    while (hi - lo > 1) {
      const mid = Math.floor((hi + lo) / 2)
      if (at(mid)(e) >= goal) hi = mid
      else lo = mid
      await pause()
    }
    n = hi
  }
  if (n < min)
    throw Error(
      kind === 'correlation'
        ? tx(
            'Pearson 相关检验力计算至少需要 4 对有效记录',
            'Power for Pearson correlation requires at least four complete pairs',
          )
        : tx(
            '回归样本量须至少比完整模型的预测变量数多 2',
            'The sample size must exceed the number of predictors in the full model by at least two',
          ),
    )
  const power = at(n)
  if (mode === 'sensitivity') {
    let lo = 0,
      hi = kind === 'correlation' ? 1 - 1e-12 : 0.1
    while (power(hi) < goal) {
      if (kind === 'correlation' || hi >= 1000)
        throw Error(
          tx(
            '无法在给定范围求解，请核对样本量和目标检验力',
            'No solution in the specified range. Check sample size and target power',
          ),
        )
      lo = hi
      hi *= 2
      await pause()
    }
    for (let i = 0; i < 60; i++) {
      const mid = (hi + lo) / 2
      if (mid === lo || mid === hi) break
      if (power(mid) >= goal) hi = mid
      else lo = mid
      await pause()
    }
    e = hi
  }
  const p = power(e)
  if (
    ![n, k, e, p].every(Number.isFinite) ||
    p < 0 ||
    p > 1.0000001 ||
    (mode !== 'power' && p + 1e-6 < (target ?? 0))
  )
    throw new Error(
      tx(
        '检验力计算未收敛，请核对参数',
        'Power calculation failed to converge. Check the settings',
      ),
    )
  const recruit = Math.ceil((n * 100) / (100 - loss))
  return { n, k, e, p, recruit, loss, ftest, twoSided }
}
