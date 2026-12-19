import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import type { CompletionUsage } from '../src/agent/completionState'
import { runTurn } from '../src/agent/turn'
import { describeUsage, recordUsage } from '../src/components/assistant/usage'

vi.mock('../src/hooks/useStates', () => ({
  useStates: { getState: () => ({ disabled: false }) },
}))
afterEach(() => vi.unstubAllGlobals())

function cacheLabel(promptTokens: number, cachedTokens: number) {
  return describeUsage(recordUsage(undefined, { promptTokens, cachedTokens })).cache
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
    expect(label.input).toMatch(/^上次输入约 [\d,]+ \/ 400k$/)
    expect(label.cache).toBeUndefined()
  })

  it('用最后一次请求的输入计算有效窗口占比，累计保留所有上报的总量', () => {
    const second = recordUsage(first, {
      promptTokens: 80_000,
      totalTokens: 81_000,
      cachedTokens: 60_000,
    })
    const { input, cache, details } = describeUsage(second)
    expect(input).toBe('上次输入 80,000 / 400k')
    expect(cache).toBe('缓存命中 75%')
    expect(details.join(' ')).toContain('有效窗口的 20%')
    expect(details.join(' ')).toContain('累计上报 185,000')
    expect(details.join(' ')).toContain('总窗口 1,000,000')
  })

  it('上次输入或缓存未上报时清除旧的明细，不能将总量当作输入', () => {
    expect(describeUsage(first).cache).toBe('缓存命中 0%')
    const second = recordUsage(first, { totalTokens: 11_000 })
    expect(describeUsage(second).input).toBe('上次输入未上报')
    expect(describeUsage(second).cache).toBeUndefined()
    const third = recordUsage(second, {})
    expect(third.reportedTotal).toBe(115_000)
    expect(describeUsage(third).details.join(' ')).not.toContain('上次请求共')
  })

  it('模型压缩用量计入累计并单列，不改变上次对话请求的输入、缓存和总量', () => {
    const compacted = recordUsage(first, {
      purpose: 'compaction',
      promptTokens: 300_000,
      cachedTokens: 270_000,
      totalTokens: 301_000,
    })
    const repeated = recordUsage(compacted, { purpose: 'compaction', totalTokens: 12_000 })
    const { input, cache, details } = describeUsage(repeated)
    expect(input).toBe('上次输入 100,000 / 400k')
    expect(cache).toBe('缓存命中 0%')
    expect(details).toContain('上次请求共 104,000 tokens')
    expect(details.join(' ')).toContain('本次对话累计上报 417,000 tokens')
    expect(details).toContain('其中模型压缩累计上报 313,000 tokens')
    expect(details.join(' ')).toContain('400,000 tokens 时，会额外请求当前模型一次')
    expect(details.join(' ')).toContain('压缩到约 200,000 tokens')
    const next = recordUsage(repeated, { promptTokens: 40_000, totalTokens: 41_000 })
    expect(next.reportedTotal).toBe(458_000)
    expect(next.reportedCompaction).toBe(313_000)
    expect(describeUsage(next).input).toBe('上次输入 40,000 / 400k')
  })

  it('压缩没有上报总量时不从输入或估算推算消耗', () => {
    const compacted = recordUsage(first, {
      purpose: 'compaction',
      promptTokens: 240_000,
      estimatedPromptTokens: 280_000,
    })
    expect(describeUsage(compacted)).toEqual(describeUsage(first))
    const only = recordUsage(undefined, { purpose: 'compaction', cachedTokens: 14_000 })
    expect(describeUsage(only).cache).toBeUndefined()
    expect(describeUsage(only).details.join(' ')).not.toContain('累计上报')
  })

  it('未上报用量时明确标注本地估算，不用估算值计算缓存或累计用量', () => {
    const noUsage = recordUsage(undefined, { estimatedPromptTokens: 80_000 })
    expect(describeUsage(noUsage).input).toBe('上次输入约 80,000 / 400k')
    expect(describeUsage(noUsage).details.join(' ')).toContain('本地估算，约占有效窗口的 20%')
    expect(describeUsage(noUsage).details.join(' ')).not.toContain('累计上报')
    const partial = recordUsage(first, { estimatedPromptTokens: 40_000, cachedTokens: 20_000 })
    expect(describeUsage(partial).cache).toBeUndefined()
    expect(partial.reportedTotal).toBe(first.reportedTotal)
  })

  it('优先使用服务商上报的输入和总量', () => {
    const usage = recordUsage(undefined, {
      promptTokens: 10_000,
      estimatedPromptTokens: 80_000,
      cachedTokens: 5_000,
      totalTokens: 11_000,
    })
    const { input, cache, details } = describeUsage(usage)
    expect(input).toBe('上次输入 10,000 / 400k')
    expect(cache).toBe('缓存命中 50%')
    expect(details.join(' ')).not.toContain('估算')
    expect(usage.reportedTotal).toBe(11_000)
  })

  it('无输入时不给出命中率，接近边界时不把部分命中显示成零或全部命中', () => {
    expect(cacheLabel(0, 0)).toBeUndefined()
    expect(cacheLabel(100_000, 1)).toBe('缓存命中 <0.1%')
    expect(cacheLabel(100_000, 99_999)).toBe('缓存命中 >99.9%')
    expect(cacheLabel(100_000, 100_000)).toBe('缓存命中 100%')
  })
})
