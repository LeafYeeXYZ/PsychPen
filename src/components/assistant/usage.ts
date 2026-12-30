import { contextLimit } from '../../agent/budget'
import type { CompletionUsage } from '../../agent/completionState'
import { tx } from '../../lib/locale'

export type ConversationUsage = {
  last: CompletionUsage
  reportedTotal: number
  reportedCompaction: number
}

export function recordUsage(
  previous: ConversationUsage | undefined,
  current: CompletionUsage,
): ConversationUsage {
  const compaction = current.purpose === 'compaction'
  const reported = current.totalTokens ?? 0
  return {
    last: compaction ? (previous?.last ?? {}) : current,
    reportedTotal: (previous?.reportedTotal ?? 0) + reported,
    reportedCompaction: (previous?.reportedCompaction ?? 0) + (compaction ? reported : 0),
  }
}

const thousands = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1, useGrouping: false })
const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 })

function rate(part: number, total: number) {
  const ratio = part / total
  if (ratio > 0 && ratio < 0.001) return '<0.1%'
  if (ratio > 0.999 && ratio < 1) return '>99.9%'
  return percent.format(ratio)
}

export function describeUsage({ last }: ConversationUsage) {
  const { promptTokens, estimatedPromptTokens, cachedTokens } = last
  const tokens = promptTokens ?? estimatedPromptTokens
  if (tokens === undefined) return
  const estimated = promptTokens === undefined
  const amount = tokens > 0 && tokens < 100 ? '<0.1' : thousands.format(tokens / 1000)
  const prefix = estimated ? tx('约 ', '≈ ') : ''
  const input = prefix + amount + ' / ' + thousands.format(contextLimit / 1000) + ' K'
  const title = tx('上下文占用 {0}', 'Context used {0}', prefix + rate(tokens, contextLimit))
  const cache =
    promptTokens && cachedTokens !== undefined
      ? tx('缓存命中 {0}', 'Cache hit: {0}', rate(cachedTokens, promptTokens))
      : undefined
  return { fraction: Math.min(tokens / contextLimit, 1), title, input, cache }
}
