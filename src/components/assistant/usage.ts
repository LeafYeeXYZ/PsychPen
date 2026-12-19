import { compactTarget, contextLimit, contextWindow } from '../../agent/budget'
import type { CompletionUsage } from '../../agent/completionState'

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

const number = new Intl.NumberFormat('zh-CN')
const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 })

function rate(part: number, total: number) {
  const ratio = part / total
  if (ratio > 0 && ratio < 0.001) return '<0.1%'
  if (ratio > 0.999 && ratio < 1) return '>99.9%'
  return percent.format(ratio)
}

export function describeUsage({ last, reportedTotal, reportedCompaction }: ConversationUsage) {
  const { promptTokens, estimatedPromptTokens, cachedTokens, totalTokens } = last
  const tokens = promptTokens ?? estimatedPromptTokens
  const estimated = promptTokens === undefined
  const input =
    tokens === undefined
      ? '上次输入未上报'
      : (estimated ? '上次输入约 ' : '上次输入 ') +
        number.format(tokens) +
        ' / ' +
        contextLimit / 1000 +
        'k'
  const details: string[] = []
  let cache: string | undefined
  if (tokens !== undefined)
    details.push(
      (estimated ? '上次输入为本地估算，约占有效窗口的 ' : '上次输入占有效窗口的 ') +
        rate(tokens, contextLimit),
    )
  if (promptTokens && cachedTokens !== undefined) {
    cache = '缓存命中 ' + rate(cachedTokens, promptTokens)
    details.push('上次输入中有 ' + number.format(cachedTokens) + ' tokens 命中缓存')
  }
  if (totalTokens !== undefined)
    details.push('上次请求共 ' + number.format(totalTokens) + ' tokens')
  if (reportedTotal)
    details.push('本次对话累计上报 ' + number.format(reportedTotal) + ' tokens，含输入和输出')
  if (reportedCompaction)
    details.push('其中模型压缩累计上报 ' + number.format(reportedCompaction) + ' tokens')
  details.push(
    '按总窗口 ' +
      number.format(contextWindow) +
      ' tokens 规划，输入达到 ' +
      number.format(contextLimit) +
      ' tokens 时，会额外请求当前模型一次，将上下文压缩到约 ' +
      number.format(compactTarget) +
      ' tokens。',
  )
  return { input, cache, details }
}
