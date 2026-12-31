import { tx } from '../../locale.ts'
import { c2p } from '../distribution/c.ts'
import { z2p } from '../distribution/z.ts'
import { cholesky, dot, multiply, quad, symmetric, type Matrix } from '../matrix.ts'
import type { ModelFit } from './normal.ts'

export type Value = { value: number; gradient: number[]; curvature?: number[] }

export function validLabel(value: unknown): value is string {
  return typeof value === 'string' && /^[\p{L}_][\p{L}\p{M}\p{N}_]*$/u.test(value)
}

const invalid = () => new RangeError(tx('参数表达式无效', 'Invalid parameter expression.'))

export function expressionTokens(source: string) {
  if (typeof source !== 'string' || source.length > 4096) throw invalid()
  return source.match(/[\p{L}_][\p{L}\p{M}\p{N}_]*|(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?|\S/gu) ?? []
}

// A column of the Hessian is needed only for observed information at the constrained optimum.
export function evaluate(
  source: string,
  labels: Map<string, Value>,
  size: number,
  column?: number,
) {
  const tokens = expressionTokens(source)
  let index = 0
  function expression(precedence = 0, depth = 0): Value {
    if (depth > 128 || index === tokens.length) throw invalid()
    const token = tokens[index++]
    let left: Value
    if (token === '(') {
      left = expression(0, depth + 1)
      if (tokens[index++] !== ')') throw invalid()
    } else if (token === '-' || token === '+') {
      const right = expression(3, depth + 1)
      left =
        token === '-'
          ? {
              value: -right.value,
              gradient: right.gradient.map((v) => -v),
              curvature: right.curvature?.map((v) => -v),
            }
          : right
    } else if (validLabel(token)) {
      const term = labels.get(token)
      if (!term) throw new RangeError(tx('未知参数 {0}', 'Unknown parameter {0}.', token))
      left = term
    } else {
      const value = Number(token)
      if (!Number.isFinite(value)) throw invalid()
      left = { value, gradient: Array<number>(size).fill(0) }
    }
    while (index < tokens.length) {
      const op = tokens[index]
      const rank = op === '*' || op === '/' ? 2 : op === '+' || op === '-' ? 1 : 0
      if (rank <= precedence) break
      index++
      const { value: a, gradient: da, curvature: ha } = left
      const { value: b, gradient: db, curvature: hb } = expression(rank, depth + 1)
      if (op === '*') {
        left = { value: a * b, gradient: da.map((v, i) => v * b + a * db[i]) }
      } else if (op === '/') {
        const value = a / b
        left = { value, gradient: da.map((v, i) => (v - value * db[i]) / b) }
      } else {
        const sign = op === '+' ? 1 : -1
        left = { value: a + sign * b, gradient: da.map((v, i) => v + sign * db[i]) }
      }
      if (column !== undefined) {
        const { value, gradient } = left
        left.curvature = da.map((v, i) => {
          const x = ha?.[i] ?? 0,
            y = hb?.[i] ?? 0
          if (op === '*') return x * b + v * db[column] + da[column] * db[i] + a * y
          if (op === '/')
            return (x - gradient[i] * db[column] - gradient[column] * db[i] - value * y) / b
          return op === '+' ? x + y : x - y
        })
      }
      if (!Number.isFinite(left.value) || !left.gradient.every(Number.isFinite))
        throw new RangeError(
          tx('表达式除以零或溢出', 'Division by zero or overflow in an expression.'),
        )
    }
    return left
  }
  const result = expression()
  if (index !== tokens.length) throw invalid()
  return result
}

export function interval(estimate: number, se: number) {
  const z = se > 0 ? estimate / se : NaN
  const margin = se > 0 ? 1.959963984540054 * se : NaN
  return {
    /**
     * Unstandardized estimate.
     *
     * 非标准化估计值。
     */
    estimate,
    /**
     * Standard error, using the delta method for a derived parameter.
     *
     * 标准误，派生参数使用 Delta 法。
     */
    se,
    /**
     * Estimate divided by its standard error.
     *
     * 估计值与标准误之比。
     */
    z,
    /**
     * Two-sided p-value for a zero population value.
     *
     * 总体参数为零的双侧检验 p 值。
     */
    p: Number.isNaN(z) ? NaN : 2 * z2p(-Math.abs(z)),
    /**
     * Lower 95% confidence limit under the normal approximation.
     *
     * 正态近似下的 95% 置信区间下限。
     */
    lower: estimate - margin,
    /**
     * Upper 95% confidence limit under the normal approximation.
     *
     * 正态近似下的 95% 置信区间上限。
     */
    upper: estimate + margin,
  }
}

function jointTest(terms: Value[], vcov: Matrix) {
  const df = terms.length
  const gradients = terms.map((t) => t.gradient)
  const projected = multiply(gradients, vcov)
  const factor = cholesky(symmetric(df, (i, j) => dot(projected[i], gradients[j])))
  if (!factor)
    throw new RangeError(
      tx(
        'Wald 检验的约束重复或协方差矩阵非正定',
        'The Wald restrictions are redundant or their covariance matrix is not positive definite.',
      ),
    )
  const solved: number[] = []
  for (const [i, term] of terms.entries()) {
    const row = factor.lower[i]
    solved.push((term.value - dot(solved, row)) / row[i])
  }
  const chi = dot(solved, solved)
  return {
    /**
     * Wald chi-square statistic for the joint null hypothesis.
     *
     * 联合原假设的 Wald 卡方统计量。
     */
    chi,
    /**
     * Number of independent restrictions.
     *
     * 独立约束的个数。
     */
    df,
    /**
     * Upper-tail probability under the joint null hypothesis.
     *
     * 联合原假设下的右尾概率。
     */
    p: c2p(chi, df),
  }
}

export function inference(
  fit: ModelFit,
  defined: Record<string, string> = {},
  wald: string[] = [],
) {
  if (!defined || typeof defined !== 'object' || Array.isArray(defined) || !Array.isArray(wald))
    throw new TypeError(
      tx(
        '派生参数须为对象，Wald 约束须为数组',
        'Use an object for derived parameters and an array for Wald restrictions.',
      ),
    )
  const { x, coordinates } = fit
  const vcov = coordinates?.vcov ?? fit.vcov
  const size = vcov.length
  if (wald.length > size)
    throw new RangeError(
      tx('Wald 约束数超过自由参数数目', 'There are more Wald restrictions than free parameters.'),
    )
  const labels = new Map<string, Value>()
  const entries = Object.entries(defined)
  if (entries.length || wald.length)
    for (const { label, id } of fit.model.groups[0].parameters)
      if (label && id >= 0 && !labels.has(label))
        labels.set(label, {
          value: x[id],
          gradient: coordinates?.jacobian[id] ?? x.map((_, i) => Number(i === id)),
        })
  const parameters = entries.map(([name, source]) => {
    if (!validLabel(name) || labels.has(name))
      throw new RangeError(
        tx('派生参数名称无效或重复 {0}', 'Invalid or duplicate derived parameter name {0}.', name),
      )
    const term = evaluate(source, labels, size)
    labels.set(name, term)
    const variance = quad(term.gradient, vcov)
    return {
      /**
       * Name assigned to the derived parameter.
       *
       * 派生参数名称。
       */
      name,
      ...interval(term.value, Math.sqrt(variance)),
    }
  })
  return {
    /**
     * Derived parameters in definition order.
     *
     * 按定义顺序列出的派生参数。
     */
    defined: parameters,
    /**
     * Joint test that all requested expressions equal zero, if specified.
     *
     * 指定 Wald 约束时，联合检验所有表达式是否均为零。
     */
    wald: wald.length
      ? jointTest(
          wald.map((source) => evaluate(source, labels, size)),
          vcov,
        )
      : undefined,
  }
}
