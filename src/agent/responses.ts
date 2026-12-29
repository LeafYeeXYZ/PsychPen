import type OpenAI from 'openai'

import { tx } from '../lib/locale'

type Item = Record<string, unknown>
type ChatMessage = OpenAI.ChatCompletionMessageParam

// Keep encrypted context with its tool batch and out of chat displays, exports and other protocols.
const replay = new WeakMap<object, { model: string; items: Item[] }>()
export function copyResponseContext(source?: object, target?: object) {
  const data = source && replay.get(source)
  if (data && target) replay.set(target, data)
}

export function responseBody(
  model: string,
  system: string,
  messages: ChatMessage[],
  tools: OpenAI.ChatCompletionTool[],
  compressing: boolean,
) {
  const input: Item[] = []
  for (const m of messages) {
    const content = typeof m.content === 'string' ? m.content : ''
    if (m.role === 'tool') {
      input.push({ type: 'function_call_output', call_id: m.tool_call_id, output: content })
    } else if (m.role === 'assistant') {
      const saved = m.tool_calls && replay.get(m.tool_calls)
      if (saved?.model === model) {
        input.push(...saved.items)
        continue
      }
      if (content) input.push({ role: m.role, content })
      for (const call of m.tool_calls ?? []) {
        if (call.type !== 'function')
          throw new Error(tx('不支持的历史工具类型', 'Unsupported tool type in chat history.'))
        input.push({
          type: 'function_call',
          call_id: call.id,
          name: call.function.name,
          arguments: call.function.arguments,
        })
      }
    } else if (m.role === 'user' || m.role === 'system' || m.role === 'developer')
      input.push({ role: m.role, content })
    else throw new Error(tx('不支持的对话消息', 'Unsupported chat message.'))
  }
  return {
    model,
    instructions: system,
    input,
    stream: true,
    store: false,
    tools: tools.map((t) => {
      if (t.type !== 'function') throw new Error(tx('不支持的工具类型', 'Unsupported tool type.'))
      return { type: 'function', ...t.function }
    }),
    tool_choice: compressing ? 'none' : undefined,
  }
}

function record(item: unknown): item is Item {
  return typeof item === 'object' && item !== null && !Array.isArray(item)
}
const invalid = () =>
  new Error(
    tx(
      'Responses 返回的内容不完整或格式异常，未执行工具',
      'Incomplete or invalid response. No tools ran.',
    ),
  )
export class ResponseEvents {
  private text = ''
  private finished = false
  private id?: string
  private items: Item[] = []

  accept(event: unknown) {
    if (!record(event) || typeof event.type !== 'string' || this.finished) throw invalid()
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
    if (type.startsWith('response.refusal.'))
      throw new Error(tx('模型拒绝了本次请求', 'The model declined this request.'))
    if (record(response) && typeof response.id === 'string') {
      if (this.id && this.id !== response.id) throw invalid()
      this.id = response.id
    }
    if (type === 'response.output_text.delta') {
      if (typeof event.delta !== 'string') throw invalid()
      this.text += event.delta
      return { choices: [{ index: 0, delta: { content: event.delta } }] }
    }
    // A truncated stream can contain valid-looking arguments. Trust only the final call list.
    if (type !== 'response.completed') return { choices: [] }
    if (
      !record(response) ||
      response.status !== 'completed' ||
      response.error ||
      !Array.isArray(response.output)
    )
      throw invalid()
    let full = ''
    const calls: Item[] = []
    for (const item of response.output as unknown[]) {
      if (!record(item)) throw invalid()
      if (item.type === 'reasoning') {
        if (typeof item.encrypted_content === 'string')
          this.items.push({
            type: 'reasoning',
            encrypted_content: item.encrypted_content,
            summary: [],
          })
      } else if (item.type === 'message') {
        if (
          item.role !== 'assistant' ||
          !Array.isArray(item.content) ||
          item.status !== 'completed'
        )
          throw invalid()
        let message = ''
        for (const part of item.content as unknown[]) {
          if (!record(part) || part.type !== 'output_text' || typeof part.text !== 'string')
            throw invalid()
          message += part.text
        }
        full += message
        this.items.push({
          role: 'assistant',
          content: message,
          ...(item.phase === 'commentary' || item.phase === 'final_answer'
            ? { phase: item.phase }
            : {}),
        })
      } else if (item.type === 'function_call') {
        if (item.status !== undefined && item.status !== 'completed') throw invalid()
        if (
          typeof item.call_id !== 'string' ||
          typeof item.name !== 'string' ||
          typeof item.arguments !== 'string'
        )
          throw invalid()
        calls.push({
          type: 'function',
          index: calls.length,
          id: item.call_id,
          function: { name: item.name, arguments: item.arguments },
        })
        this.items.push({
          type: item.type,
          call_id: item.call_id,
          name: item.name,
          arguments: item.arguments,
        })
      } else throw invalid()
    }
    if (this.text && full !== this.text) throw invalid()
    this.finished = true
    return {
      usage: response.usage,
      choices: [
        {
          index: 0,
          delta: { content: this.text ? '' : full, tool_calls: calls },
          finish_reason: calls.length ? 'tool_calls' : 'stop',
        },
      ],
    }
  }

  remember(model: string, calls: unknown[]) {
    if (this.finished && calls.length) replay.set(calls, { model, items: this.items })
  }
}
