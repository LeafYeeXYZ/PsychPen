import { describe, expect, it } from 'vite-plus/test'

import { criticalValues, probability } from '../src/lib/calculates/conversion'

describe('工具页与助手的极端分位数（本机 R 对照）', () => {
  // Compare against 2 * pt(-abs(t), df) by ratio so underflow to zero fails.
  it.each([
    [9, 500, 4.7137385052195015e-18],
    [10, 1000, 1.6670702958600081e-22],
    [-12, 1000, 4.3240573867745648e-31],
  ])('双尾 t = %d，df = %d，保留极小概率', (t, df, p) => {
    expect(probability('t2', t, df, 1) / p).toBeCloseTo(1, 10)
  })

  // Near p = 1, R can round the upper-tail quantile to zero. Use the reciprocal identity
  // 1 / qf(1 - p, df2, df1, lower.tail = FALSE) instead.
  it.each([
    [1e-12, 2.5, 1000, 23.520617161662916],
    [1e-7, 1000, 1, 63630154209862.82],
    [1 - 1e-12, 1, 1, 2.4672919351666781e-24],
  ])('F 临界值 p = %d，df₁ = %d，df₂ = %d', (p, df1, df2, expected) => {
    const [f] = criticalValues('f', p, df1, df2)
    expect(f / expected).toBeCloseTo(1, 9)
    expect(probability('f', f, df1, df2) / p).toBeCloseTo(1, 9)
  })

  it('F 双尾在中位数附近的数值误差不能使概率超过 1', () => {
    expect(probability('f2', 1, 1, 1)).toBeLessThanOrEqual(1)
  })

  // qchisq(p, df, lower.tail = FALSE)
  it.each([
    [1 - 1e-12, 12, 0.060133346587072256],
    [1e-12, 1000, 1347.6200538569046],
    [0.05, 1000000, 1002327.310781219],
    [0.5, 10000000, 9999999.333333341],
  ])('卡方临界值 p = %d，df = %d', (p, df, expected) => {
    const [chi] = criticalValues('chi', p, df, 1)
    expect(chi / expected).toBeCloseTo(1, 10)
  })
})
