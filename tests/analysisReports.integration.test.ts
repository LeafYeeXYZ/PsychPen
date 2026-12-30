import { LinearRegressionStandard } from 'psychpen/regression'
import { expect, it } from 'vite-plus/test'

import { multiLinearAnalysis } from '../src/lib/calculates/multiLinearReport'

it('时间戳平移后的报告方程保留原始斜率的完整精度', () => {
  const times = [1, 2, 4, 5, 6, 8, 9, 10]
  const other = [1, 2, 2, 1, 3, 4, 3, 2]
  const outcome = [1, 3, 2, 4, 7, 5, 8, 8]
  const shifted = times.map((t, i) => [t + 1_700_000_000, other[i]])
  const fit = new LinearRegressionStandard(shifted, outcome)
  const report = multiLinearAnalysis(
    shifted.map(([a, b], i) => ({ x: a, z: b, y: outcome[i] })),
    { x: ['x', 'z'], y: 'y', method: 'standard' },
  ).report
  expect(report).toContain(
    `y = 4.75 + ${fit.coefficients[1]} × (x1 − 1700000005.625) + ${fit.coefficients[2]} × (x2 − 2.25)`,
  )
})
