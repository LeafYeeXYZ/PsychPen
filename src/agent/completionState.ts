const completionDiagnostics = {
  invalidResponse: '聊天响应格式不正确',
  missingChoices: '聊天响应缺少 choices',
  unsupportedChoice: '聊天响应包含不支持的 choice',
  missingDelta: '聊天响应缺少 delta',
  invalidContent: '聊天响应内容格式不正确',
  invalidTools: '聊天响应工具调用格式不正确',
  serviceError: '聊天服务返回错误，已停止本次回复',
  refusal: '聊天服务拒绝了本次请求，未执行本次回复中的工具',
  contentAfterCompletion: '聊天结束后仍返回了内容',
  lengthLimit: '聊天回复达到长度限制，未完整生成',
  contentFiltered: '聊天回复被内容过滤，未完整生成',
  unsupportedFinishReason: '聊天响应包含不支持的结束原因',
  inconsistentFinishReason: '聊天响应包含不一致的结束标志',
  missingFinishReason: '聊天响应意外中断，未收到完整结束标志',
  unexpectedToolsFinishReason: '聊天工具调用与结束标志不一致',
  missingTools: '聊天结束标志为 tool_calls, 但未返回工具调用',
  emptyReply: '聊天服务返回了空回复',
} as const

class ChatCompletionError extends Error {
  constructor(reason: keyof typeof completionDiagnostics) {
    super(completionDiagnostics[reason])
    this.name = 'ChatCompletionError'
  }
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export type CompletionUsage = {
  purpose?: 'compaction'
  totalTokens?: number
  promptTokens?: number
  estimatedPromptTokens?: number
  cachedTokens?: number
}

type AcceptedChatChunk = {
  choices: {
    index?: number
    delta: {
      content?: string
      tool_calls?: unknown[]
      reasoning_content?: string
      reasoning_details?: unknown[]
    }
    finish_reason?: string | null
  }[]
}

function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function sum(a?: number, b?: number) {
  return a === undefined || b === undefined ? undefined : count(a + b)
}

/** 同一次请求的用量可能分片或重复上报，只更新有效字段。缓存命中已计入输入。 */
function readUsage(usage: CompletionUsage, value: unknown) {
  if (!isRecord(value)) return
  const details = value.prompt_tokens_details ?? value.input_tokens_details
  const hits = count(value.prompt_cache_hit_tokens)
  const cached =
    (isRecord(details) ? count(details.cached_tokens) : undefined) ??
    hits ??
    count(value.cached_tokens)
  const prompt =
    count(value.prompt_tokens) ??
    count(value.input_tokens) ??
    sum(hits, count(value.prompt_cache_miss_tokens))
  if (prompt !== undefined) {
    usage.promptTokens = prompt
    if (usage.cachedTokens !== undefined && usage.cachedTokens > prompt) delete usage.cachedTokens
    if (usage.totalTokens !== undefined && usage.totalTokens < prompt) delete usage.totalTokens
  }
  if (cached !== undefined && (usage.promptTokens === undefined || cached <= usage.promptTokens))
    usage.cachedTokens = cached
  const output = count(value.completion_tokens) ?? count(value.output_tokens)
  const reported = count(value.total_tokens)
  const total =
    reported && reported >= (usage.promptTokens ?? 0) ? reported : sum(usage.promptTokens, output)
  if (total) usage.totalTokens = total
}

function readDelta(value: unknown): AcceptedChatChunk['choices'][number]['delta'] {
  if (!isRecord(value)) throw new ChatCompletionError('missingDelta')
  if (value.refusal != null && value.refusal !== '') throw new ChatCompletionError('refusal')
  if (value.content != null && typeof value.content !== 'string') {
    throw new ChatCompletionError('invalidContent')
  }
  if (value.tool_calls != null && !Array.isArray(value.tool_calls)) {
    throw new ChatCompletionError('invalidTools')
  }
  const delta: AcceptedChatChunk['choices'][number]['delta'] = {}
  if (typeof value.content === 'string') delta.content = value.content
  if (Array.isArray(value.tool_calls)) delta.tool_calls = value.tool_calls
  if (typeof value.reasoning_content === 'string') delta.reasoning_content = value.reasoning_content
  if (Array.isArray(value.reasoning_details)) delta.reasoning_details = value.reasoning_details
  return delta
}

/** 只有在成功得到终止 choice 之后，回合才可被保存或执行工具 */
export class ChatCompletionState {
  private finishReason: 'stop' | 'tool_calls' | null = null
  readonly usage: CompletionUsage = {}

  accept(value: unknown): AcceptedChatChunk {
    if (!isRecord(value)) {
      throw new ChatCompletionError('invalidResponse')
    }
    if (value.error) throw new ChatCompletionError('serviceError')
    if (!Array.isArray(value.choices)) throw new ChatCompletionError('missingChoices')
    readUsage(this.usage, value.usage)
    if (value.choices.length === 0) return { choices: [] }
    const rawChoice = value.choices[0]
    if (value.choices.length !== 1 || !isRecord(rawChoice) || rawChoice.index !== 0) {
      throw new ChatCompletionError('unsupportedChoice')
    }
    const delta = readDelta(rawChoice.delta)
    if (this.finishReason && (delta.content || delta.tool_calls?.length)) {
      throw new ChatCompletionError('contentAfterCompletion')
    }
    if (rawChoice.finish_reason != null) {
      if (rawChoice.finish_reason === 'length') throw new ChatCompletionError('lengthLimit')
      if (rawChoice.finish_reason === 'content_filter')
        throw new ChatCompletionError('contentFiltered')
      if (rawChoice.finish_reason !== 'stop' && rawChoice.finish_reason !== 'tool_calls') {
        throw new ChatCompletionError('unsupportedFinishReason')
      }
      if (this.finishReason && this.finishReason !== rawChoice.finish_reason) {
        throw new ChatCompletionError('inconsistentFinishReason')
      }
      this.finishReason = rawChoice.finish_reason === 'tool_calls' ? 'tool_calls' : 'stop'
    }
    const choice = {
      index: 0,
      delta,
      finish_reason:
        rawChoice.finish_reason === 'stop' || rawChoice.finish_reason === 'tool_calls'
          ? rawChoice.finish_reason
          : rawChoice.finish_reason === null
            ? null
            : undefined,
    }
    return { choices: [choice] }
  }

  complete(content: string, toolCount: number, aborted = false): void {
    if (aborted) throw new DOMException('聊天请求已取消', 'AbortError')
    if (!this.finishReason) throw new ChatCompletionError('missingFinishReason')
    if (toolCount > 0) {
      if (this.finishReason !== 'tool_calls')
        throw new ChatCompletionError('unexpectedToolsFinishReason')
    } else {
      if (this.finishReason !== 'stop') throw new ChatCompletionError('missingTools')
      if (!content.trim()) throw new ChatCompletionError('emptyReply')
    }
  }
}
