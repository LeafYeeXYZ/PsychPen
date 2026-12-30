import { describe, it, expect } from 'vite-plus/test'

import { criticalValues, distributions, probability } from '../src/lib/calculates/conversion'

describe('统计量与 P 值换算（参考 R 的 pt、qf、pchisq 和 pnorm）', () => {
  it('单尾 t 换算使用右尾，负数和大于 0.5 的概率互逆', () => {
    const p = probability('t', -2, 30, 1)
    expect(p).toBeCloseTo(0.972687477518508, 11)
    expect(criticalValues('t', p, 30, 1)[0]).toBeCloseTo(-2, 6)
    expect(criticalValues('t2', 1, 30, 1)).toEqual([0])
  })
  it('显示等尾 F 检验的上下临界值，p=1 返回中位数', () => {
    const [lower, upper] = criticalValues('f2', 0.05, 1, 30)
    expect(lower).toBeCloseTo(0.000998587589637889, 9)
    expect(upper).toBeCloseTo(5.56753499651077, 6)
    expect(criticalValues('f2', 1, 1, 30)[0]).toBeCloseTo(0.466155336762635, 7)
  })
  for (const { id } of distributions) {
    it(id + ' 双向换算和端点', () => {
      for (const p of [0, 0.01, 0.15, 0.9, 1]) {
        const values = criticalValues(id, p, 5, 12)
        for (const value of values) expect(probability(id, value, 5, 12)).toBeCloseTo(p, 6)
      }
    })
  }
})
