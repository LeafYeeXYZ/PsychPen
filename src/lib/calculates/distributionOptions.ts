export const distributions = [
  { id: 'z', name: '标准正态分布', tail: '左尾', symbol: 'Z', degrees: 0 },
  { id: 't', name: 'T 分布', tail: '右尾', symbol: 't', degrees: 1 },
  { id: 't2', name: 'T 分布', tail: '双尾', symbol: 't', degrees: 1 },
  { id: 'f', name: 'F 分布', tail: '右尾', symbol: 'F', degrees: 2 },
  { id: 'f2', name: 'F 分布', tail: '双尾', symbol: 'F', degrees: 2 },
  { id: 'chi', name: '卡方分布', tail: '右尾', symbol: 'χ²', degrees: 1 },
] as const
export type Distribution = (typeof distributions)[number]
