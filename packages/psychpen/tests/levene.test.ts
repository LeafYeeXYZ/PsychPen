import { expect, it } from 'vite-plus/test'

import { LeveneTest } from '../src/core'

it.each(['mean', 'median'] as const)('Levene 使用 %s 时不能将舍入误差报告为显著差异', (center) => {
  // The extra distinct value differs from 0.3 by just one ulp.
  expect(
    () => new LeveneTest([0.1 + 0.2, 0.3, 0.6, 0.6, 1, 1, 3, 3], [1, 1, 1, 1, 2, 2, 2, 2], center),
  ).toThrow('绝对离差缺少变异')
  // A group with constant deviations is valid if another group supplies within-group variation.
  const mixed = new LeveneTest([1, 3, 0, 2, 4], [1, 1, 2, 2, 2], center)
  expect(mixed.w).toBeCloseTo(0.15, 12)
})

it.each([1e-180, 1e-10, 1, 1e170])(
  'Levene 保留真实的组内变异，量纲缩放 %s 后统计量不变',
  (scale) => {
    const scores = [1, 2, 3, 4, 5, 10, 12, 18, 19, 21].map((value) => value * scale)
    const groups = [1, 1, 1, 1, 1, 2, 2, 2, 2, 2]
    const average = new LeveneTest(scores, groups, 'mean')
    const median = new LeveneTest(scores, groups, 'median')
    expect(average.w).toBeCloseTo(12.25, 11)
    expect(median.w).toBeCloseTo(2.4, 11)
    expect(average.p).toBeCloseTo(0.0080790822604, 11)
    expect(median.p).toBeCloseTo(0.1599284930553, 11)
  },
)
