import { c2p, f2p, p2c, p2f, p2t, p2z, t2p, z2p } from 'psychpen/distributions'

import { tx } from '../locale'
import type { Distribution } from './distributionOptions'

export { distributions, type Distribution } from './distributionOptions'

/**
 * Use the left tail for z, the right tail for t, F and χ², and both tails for t2 and f2.
 * z 取左尾，t、F 和 χ² 取右尾，t2 和 f2 取双尾。
 */
export function probability(id: Distribution['id'], value: number, df1: number, df2: number) {
  switch (id) {
    case 'z':
      return z2p(value)
    case 't': {
      const tail = t2p(value, df1, false)
      return value < 0 ? 1 - tail : tail
    }
    case 't2':
      return t2p(value, df1)
    case 'f':
      return f2p(value, df1, df2)
    case 'f2':
      return f2p(value, df1, df2, true)
    case 'chi':
      return c2p(value, df1)
  }
}

export function criticalValues(id: Distribution['id'], p: number, df1: number, df2: number) {
  switch (id) {
    case 'z':
      return [p2z(p)]
    case 't':
      return [p2t(p, df1, false)]
    case 't2': {
      const upper = p2t(p, df1)
      return p === 1 ? [0] : [-upper, upper]
    }
    case 'f':
      return [p2f(p, df1, df2)]
    case 'f2': {
      const upper = p2f(p, df1, df2, true)
      return p === 1 ? [upper] : [1 / p2f(p, df2, df1, true), upper]
    }
    case 'chi':
      return [p2c(p, df1)]
  }
}

export interface ConversionInput {
  value: number | null
  df1: number | null
  df2: number | null
}

export function conversionField({ id }: Distribution, inverse: boolean) {
  return (inverse ? 'p' : 's') + '-' + id
}

export function conversionMinimum({ degrees, id }: Distribution, inverse: boolean) {
  return inverse || degrees === 2 || id === 'chi' ? 0 : undefined
}

function format(value: number) {
  if (value === Infinity) return '+∞'
  if (value === -Infinity) return '−∞'
  if (value !== 0 && Math.abs(value) < 1e-6) return value.toExponential(4)
  if (value < 1 && value > 1 - 1e-6) return String(value)
  return value.toFixed(6)
}

/**
 * Return the formatted conversion or `undefined` for incomplete or invalid inputs.
 * 返回格式化的换算结果。输入不完整或无效时返回 `undefined`。
 */
export function conversionResult(
  distribution: Distribution,
  inverse: boolean,
  { value, df1, df2 }: ConversionInput,
) {
  const { id } = distribution
  const min = conversionMinimum(distribution, inverse)
  if (
    value === null ||
    !Number.isFinite(value) ||
    (min !== undefined && value < min) ||
    (inverse && value > 1) ||
    df1 === null ||
    !Number.isFinite(df1) ||
    df1 < 1 ||
    df2 === null ||
    !Number.isFinite(df2) ||
    df2 < 1
  )
    return
  const values = inverse ? criticalValues(id, value, df1, df2) : [probability(id, value, df1, df2)]
  if (
    values.some(
      (v) => Number.isNaN(v) || (!Number.isFinite(v) && !(inverse && (value === 0 || value === 1))),
    )
  )
    return
  return values.map(format).join(tx('，', ', '))
}
