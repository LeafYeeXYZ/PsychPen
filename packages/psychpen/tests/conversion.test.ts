import { it, expect } from 'vite-plus/test'

import { c2p, p2c, t2p, z2p } from '../src/core/distribution'

it('保留极小尾部概率和大自由度结果', () => {
  expect(t2p(20, 30) / 6.74908366577128e-19).toBeCloseTo(1, 10)
  expect(c2p(200, 5) / 2.84062289864153e-41).toBeCloseTo(1, 10)
  expect(p2c(c2p(200, 5), 5)).toBeCloseTo(200, 9)
  expect(c2p(1000, 1000)).toBeCloseTo(0.49405285382924, 10)
  expect(z2p(-10) / 7.61985302416e-24).toBeCloseTo(1, 10)
})
