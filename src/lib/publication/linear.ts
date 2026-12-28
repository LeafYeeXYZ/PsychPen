import { tx } from '../locale'
import type { LinearRegressionOne } from '../statistics/regression/linear'
import { value, type ResultTable } from './table'
type Sums = Pick<LinearRegressionOne, 'dfT' | 'dfR' | 'dfE' | 'SSt' | 'SSr' | 'SSe'>
export function modelDetails(m: Sums, sample: string): ResultTable {
  return {
    id: 'anova',
    title: tx('模型细节', 'Model details'),
    sample,
    n: m.dfT + 1,
    headers: [
      tx('误差项', 'Source'),
      tx('自由度 (df)', 'df'),
      tx('平方和 (SS)', 'SS'),
      tx('均方 (MS)', 'MS'),
    ],
    rows: [
      [tx('总和 (T)', 'Total (T)'), m.dfT, value(m.SSt), value(m.SSt / m.dfT)],
      [tx('回归 (R)', 'Regression (R)'), m.dfR, value(m.SSr), m.dfR ? value(m.SSr / m.dfR) : '—'],
      [tx('残差 (E)', 'Residual (E)'), m.dfE, value(m.SSe), value(m.SSe / m.dfE)],
    ],
  }
}
