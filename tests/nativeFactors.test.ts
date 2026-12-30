import { describe, expect, it } from 'vite-plus/test'

import { efaReport } from '../src/lib/calculates/efaReport'
import { rankData } from './fixtures/rankData'

const signal = new AbortController().signal

describe('探索性因素分析输入', () => {
  it('拒绝因子过多和重复题', async () => {
    const options = {
      variables: ['a', 'b', 'c'],
      extraction: 'ml' as const,
      rotation: 'none' as const,
      seed: 1,
      iterations: 10,
      ordinal: false,
    }
    await expect(efaReport(rankData, { ...options, factors: 2 }, signal)).rejects.toThrow('自由度')
    await expect(
      efaReport(rankData, { ...options, variables: ['a', 'a', 'c'] }, signal),
    ).rejects.toThrow('重复')
  })
})
