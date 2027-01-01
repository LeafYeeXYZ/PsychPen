import type OpenAI from 'openai'

import { tx } from '../lib/locale'
import { sameConnection, type Connection } from './providers'

type ToolCall = Pick<
  OpenAI.Responses.ResponseFunctionToolCall,
  'type' | 'call_id' | 'name' | 'arguments'
>
export type ChatMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; calls?: ToolCall[] }
  | { role: 'tool'; content: string; callId: string }

export type CompletionUsage = {
  purpose?: 'compaction'
  totalTokens?: number
  promptTokens?: number
  estimatedPromptTokens?: number
  cachedTokens?: number
}

type Item = Record<string, unknown>
interface ResponseContext {
  ai: Connection
  id?: string
  items: Item[]
}

// Response IDs and reasoning belong to the exact reply, never to the visible chat or exports.
export const responseContext = new WeakMap<ChatMessage, ResponseContext>()

export function contextFor(ai: Connection, message: ChatMessage) {
  const saved = responseContext.get(message)
  if (saved && sameConnection(ai, saved.ai)) return saved
}

function record(item: unknown): item is Item {
  return typeof item === 'object' && item !== null && !Array.isArray(item)
}

function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function usage(value: unknown): CompletionUsage {
  if (!record(value)) return {}
  const promptTokens = count(value.input_tokens)
  const output = count(value.output_tokens)
  const total = count(value.total_tokens)
  const details = value.input_tokens_details
  const cached = record(details) ? count(details.cached_tokens) : undefined
  const result: CompletionUsage = {}
  if (promptTokens !== undefined) {
    result.promptTokens = promptTokens
    if (cached !== undefined && cached <= promptTokens) result.cachedTokens = cached
  }
  if (total && total >= (promptTokens ?? 0)) result.totalTokens = total
  else if (promptTokens !== undefined && output !== undefined)
    result.totalTokens = count(promptTokens + output)
  return result
}

export function answerText(text: string) {
  return text.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim()
}

const invalid = () =>
  new Error(
    tx(
      'Responses 返回的内容不完整或格式异常，未执行工具',
      'Incomplete or invalid response. No tools ran.',
    ),
  )
const refusal = () => new Error(tx('模型拒绝了本次请求', 'The model declined this request.'))

// Some providers parse earlier arguments even after a tool reported invalid JSON.
function replayCall(call: ToolCall) {
  try {
    if (record(JSON.parse(call.arguments))) return call
  } catch {
    // Execution still validates the original arguments.
  }
  return { ...call, arguments: '{}' }
}

export function inputItems(message: ChatMessage, ai?: Connection): Item[] {
  if (message.role === 'tool')
    return [{ type: 'function_call_output', call_id: message.callId, output: message.content }]
  const { role, content } = message
  if (role === 'user') return [{ role, content }]
  const saved = ai ? contextFor(ai, message) : responseContext.get(message)
  if (saved) return saved.items
  return [...(content ? [{ role, content }] : []), ...(message.calls ?? []).map(replayCall)]
}

function readOutput(output: unknown[]) {
  let text = ''
  const calls: ToolCall[] = []
  const items: Item[] = []
  for (const item of output) {
    if (!record(item) || (item.status !== undefined && item.status !== 'completed')) throw invalid()
    if (item.type === 'reasoning') {
      if (typeof item.encrypted_content === 'string')
        items.push({ type: 'reasoning', encrypted_content: item.encrypted_content, summary: [] })
      else if (Array.isArray(item.content))
        items.push({ type: 'reasoning', content: item.content, summary: [] })
    } else if (item.type === 'message') {
      if (item.role !== 'assistant' || !Array.isArray(item.content) || item.status !== 'completed')
        throw invalid()
      let message = ''
      for (const part of item.content as unknown[]) {
        if (!record(part)) throw invalid()
        if (part.type === 'refusal') throw refusal()
        if (part.type !== 'output_text' || typeof part.text !== 'string') throw invalid()
        message += part.text
      }
      text += message
      items.push({
        role: 'assistant',
        content: message,
        ...(item.phase === 'commentary' || item.phase === 'final_answer'
          ? { phase: item.phase }
          : {}),
      })
    } else if (item.type === 'function_call') {
      if (calls.length >= 32)
        throw new Error(
          tx('单次请求操作过多，请拆分任务', 'Too many actions in one request. Split the task.'),
        )
      const { call_id, name, arguments: args } = item
      if (
        typeof call_id !== 'string' ||
        !call_id.trim() ||
        typeof name !== 'string' ||
        !name.trim() ||
        typeof args !== 'string' ||
        calls.some((call) => call.call_id === call_id)
      )
        throw invalid()
      const call: ToolCall = { type: 'function_call', call_id, name, arguments: args }
      calls.push(call)
      items.push(replayCall(call))
    } else throw invalid()
  }
  const content = answerText(text)
  if (!content && !calls.length)
    throw new Error(tx('聊天服务返回了空回复', 'The service returned an empty reply.'))
  return { text, content, calls, items }
}

export async function readResponse(
  stream: AsyncIterable<unknown>,
  signal: AbortSignal,
  onText?: (text: string) => void,
) {
  let text = ''
  let id: string | undefined
  let completed: Item | undefined
  for await (const event of stream) {
    signal.throwIfAborted()
    if (!record(event) || typeof event.type !== 'string' || completed) throw invalid()
    const { type, response } = event
    if (
      type === 'error' ||
      type === 'response.failed' ||
      type === 'response.incomplete' ||
      type === 'response.cancelled'
    )
      throw new Error(
        tx(
          'AI 服务未能完成回复，未执行工具',
          'The AI service returned an incomplete answer. No tools ran.',
        ),
      )
    if (type.startsWith('response.refusal.')) throw refusal()
    if (record(response) && typeof response.id === 'string') {
      if (id && id !== response.id) throw invalid()
      id = response.id
    }
    if (type === 'response.output_text.delta') {
      if (typeof event.delta !== 'string') throw invalid()
      text += event.delta
      onText?.(answerText(text))
    }
    // A truncated stream can contain valid-looking arguments. Trust only the final call list.
    if (type === 'response.completed') {
      if (!record(response) || response.status !== 'completed' || response.error) throw invalid()
      completed = response
    }
  }
  signal.throwIfAborted()
  if (!completed || !Array.isArray(completed.output)) throw invalid()
  const result = readOutput(completed.output)
  if (text && result.text !== text) throw invalid()
  if (!text && result.content) onText?.(result.content)
  return {
    content: result.content,
    calls: result.calls,
    items: result.items,
    id: completed.store === false ? undefined : id?.trim() || undefined,
    usage: usage(completed.usage),
  }
}
