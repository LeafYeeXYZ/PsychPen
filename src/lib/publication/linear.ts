import type { LinearRegressionOne } from '../statistics/regression/linear'
import { value, type ResultTable } from './table'
type Sums = Pick<LinearRegressionOne, 'dfT' | 'dfR' | 'dfE' | 'SSt' | 'SSr' | 'SSe'>
export function modelDetails(m: Sums, sample: string): ResultTable {
  return {
    id: 'anova',
    title: '模型细节',
    sample,
    n: m.dfT + 1,
    headers: ['误差项', '自由度 (df)', '平方和 (SS)', '均方 (MS)'],
    rows: [
      ['总和 (T)', m.dfT, value(m.SSt), value(m.SSt / m.dfT)],
      ['回归 (R)', m.dfR, value(m.SSr), m.dfR ? value(m.SSr / m.dfR) : '—'],
      ['残差 (E)', m.dfE, value(m.SSe), value(m.SSe / m.dfE)],
    ],
  }
}
