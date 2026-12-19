import { c2p, f2p, p2c, p2f, p2t, p2z, t2p, z2p } from '../statistics/distribution'

export const distributions = [
  { id: 'z', name: '标准正态分布', tail: '左尾', symbol: 'Z', degrees: 0 },
  { id: 't', name: 'T 分布', tail: '右尾', symbol: 't', degrees: 1 },
  { id: 't2', name: 'T 分布', tail: '双尾', symbol: 't', degrees: 1 },
  { id: 'f', name: 'F 分布', tail: '右尾', symbol: 'F', degrees: 2 },
  { id: 'f2', name: 'F 分布', tail: '双尾', symbol: 'F', degrees: 2 },
  { id: 'chi', name: '卡方分布', tail: '右尾', symbol: 'χ²', degrees: 1 },
] as const
export type Distribution = (typeof distributions)[number]

/** 单尾采用标明的方向，双尾平分显著性水平。 */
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
