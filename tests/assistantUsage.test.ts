import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import type { CompletionUsage } from '../src/agent/completionState'
import { runTurn } from '../src/agent/turn'
import { describeUsage, recordUsage } from '../src/components/assistant/usage'

vi.mock('../src/hooks/useStates', () => ({
  useStates: { getState: () => ({ disabled: false }) },
}))
afterEach(() => vi.unstubAllGlobals())

function cacheLabel(promptTokens: number, cachedTokens: number) {
  return describeUsage(recordUsage(undefined, { promptTokens, cachedTokens }))?.cache
}

describe('助手用量反馈', () => {
  const first = recordUsage(undefined, {
    promptTokens: 100_000,
    cachedTokens: 0,
    totalTokens: 104_000,
  })

  it('兼容接口完全没有返回 usage 时，完成对话后仍能显示本地估算', async () => {
    const reply = { choices: [{ index: 0, delta: { content: '完成' }, finish_reason: 'stop' }] }
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('data: ' + JSON.stringify(reply) + '\n\ndata: [DONE]\n\n'),
      )
    vi.stubGlobal('fetch', request)
    const onUsage = vi.fn<(value: CompletionUsage) => void>()
    await runTurn({
      ai: { endpoint: 'https://example.invalid/v1', apiKey: 'mock', model: 'test' },
      messages: [],
      input: '你好',
      signal: new AbortController().signal,
      confirm: vi.fn(),
      onMessages: vi.fn(),
      onWaiting: vi.fn(),
      onUsage,
    })
    expect(onUsage).toHaveBeenCalledOnce()
    const last = onUsage.mock.calls[0][0]
    expect(last.estimatedPromptTokens).toBeGreaterThan(0)
    expect(last.promptTokens).toBeUndefined()
    const label = describeUsage(recordUsage(undefined, last))
    expect(label?.input).toMatch(/^约 \d+(?:\.\d)? \/ 400 K$/)
    expect(label?.cache).toBeUndefined()
  })

  it.each([
    [0, '0'],
    [1, '<0.1'],
    [99, '<0.1'],
    [100, '0.1'],
    [12_000, '12'],
    [12_349, '12.3'],
    [12_350, '12.4'],
    [400_000, '400'],
  ])('将 %i 个输入 token 以 K 为单位显示', (tokens, amount) => {
    const stats = describeUsage(recordUsage(undefined, { promptTokens: tokens }))
    expect(stats?.input).toBe(amount + ' / 400 K')
    expect(stats?.fraction).toBe(tokens / 400_000)
  })

  it('只显示最近一次请求的输入与命中率，实测值优先于估算', () => {
    const usage = recordUsage(first, {
      promptTokens: 80_000,
      estimatedPromptTokens: 90_000,
      totalTokens: 81_000,
      cachedTokens: 60_000,
    })
    expect(describeUsage(usage)).toStrictEqual({
      fraction: 0.2,
      title: '上下文占用 20%',
      input: '80 / 400 K',
      cache: '缓存命中 75%',
    })
    expect(usage.reportedTotal).toBe(185_000)
  })

  it('估算输入不能用于计算命中率或累计用量', () => {
    const usage = recordUsage(first, { estimatedPromptTokens: 12_300, cachedTokens: 5_000 })
    expect(describeUsage(usage)).toStrictEqual({
      fraction: 0.03075,
      title: '上下文占用 约 3.1%',
      input: '约 12.3 / 400 K',
      cache: undefined,
    })
    expect(usage.reportedTotal).toBe(first.reportedTotal)
  })

  it('没有输入量时隐藏占用信息，不沿用旧值或拿累计用量代替', () => {
    const second = recordUsage(first, { totalTokens: 11_000 })
    expect(describeUsage(second)).toBeUndefined()
    expect(second.reportedTotal).toBe(115_000)
    expect(describeUsage(recordUsage(second, {}))).toBeUndefined()
  })

  it('压缩消耗只计入累计，不覆盖上次对话的占用量和命中率', () => {
    const compacted = recordUsage(first, {
      purpose: 'compaction',
      promptTokens: 300_000,
      cachedTokens: 270_000,
      totalTokens: 301_000,
    })
    const repeated = recordUsage(compacted, { purpose: 'compaction', totalTokens: 12_000 })
    expect(describeUsage(repeated)).toEqual(describeUsage(first))
    expect(repeated.reportedTotal).toBe(417_000)
    expect(repeated.reportedCompaction).toBe(313_000)
    const next = recordUsage(repeated, { promptTokens: 40_000, totalTokens: 41_000 })
    expect(next.reportedTotal).toBe(458_000)
    expect(next.reportedCompaction).toBe(313_000)
    expect(describeUsage(next)?.input).toBe('40 / 400 K')
  })

  it('压缩没有上报总量时不从输入或估算推算消耗', () => {
    const only = recordUsage(undefined, {
      purpose: 'compaction',
      promptTokens: 240_000,
      estimatedPromptTokens: 280_000,
    })
    expect(describeUsage(only)).toBeUndefined()
    expect(only.reportedCompaction).toBe(0)
    expect(only.reportedTotal).toBe(0)
  })

  it('区分无输入、明确未命中和接近边界的命中率', () => {
    expect(cacheLabel(0, 0)).toBeUndefined()
    expect(cacheLabel(100_000, 0)).toBe('缓存命中 0%')
    expect(cacheLabel(100_000, 1)).toBe('缓存命中 <0.1%')
    expect(cacheLabel(100_000, 99_999)).toBe('缓存命中 >99.9%')
    expect(cacheLabel(100_000, 100_000)).toBe('缓存命中 100%')
  })
})
