const completionDiagnostics = {
  invalidResponse: '聊天响应格式不正确',
  missingChoices: '聊天响应缺少 choices',
  unsupportedChoice: '聊天响应包含不支持的 choice',
  missingDelta: '聊天响应缺少 delta',
  invalidContent: '聊天响应内容格式不正确',
  invalidTools: '聊天响应工具调用格式不正确',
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

type AcceptedChatChunk = {
  usage?: { total_tokens?: number }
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

function readChunkError(value: unknown): string | undefined {
  if (value == null) return undefined
  if (!isRecord(value)) return '未知错误'
  return typeof value.message === 'string' ? value.message : '未知错误'
}

function readUsage(value: unknown): { total_tokens?: number } | undefined {
  if (!isRecord(value)) return undefined
  if (
    typeof value.total_tokens === 'number' &&
    Number.isFinite(value.total_tokens) &&
    value.total_tokens > 0
  ) {
    return { total_tokens: value.total_tokens }
  }
  const promptTokens = value.prompt_tokens
  const completionTokens = value.completion_tokens
  if (
    typeof promptTokens === 'number' &&
    Number.isFinite(promptTokens) &&
    promptTokens >= 0 &&
    typeof completionTokens === 'number' &&
    Number.isFinite(completionTokens) &&
    completionTokens >= 0 &&
    promptTokens + completionTokens > 0
  ) {
    return { total_tokens: promptTokens + completionTokens }
  }
  return {}
}

function readDelta(value: unknown): AcceptedChatChunk['choices'][number]['delta'] {
  if (!isRecord(value)) throw new ChatCompletionError('missingDelta')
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

  accept(value: unknown): AcceptedChatChunk {
    if (!isRecord(value)) {
      throw new ChatCompletionError('invalidResponse')
    }
    if (value.error) throw new Error(`聊天服务返回错误: ${readChunkError(value.error)}`)
    if (!Array.isArray(value.choices)) throw new ChatCompletionError('missingChoices')
    const usage = readUsage(value.usage)
    if (value.choices.length === 0) {
      return usage ? { usage, choices: [] } : { choices: [] }
    }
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
    return usage ? { usage, choices: [choice] } : { choices: [choice] }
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
