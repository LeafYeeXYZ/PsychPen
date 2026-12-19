import type OpenAI from 'openai'

import { funcsTools } from '../tools/tools'
import { ChatCompletionState } from './completionState'
import { readChatEventStream } from './stream'
import { appendToolCalls, isCompleteFunctionToolCall } from './toolCalls'

export type Message = OpenAI.ChatCompletionMessageParam & { id: string }

export function answerText(text: string) {
  return text.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim()
}

export interface Connection {
  endpoint: string
  apiKey: string
  model: string
}

async function openStream(ai: Connection, body: string, signal: AbortSignal) {
  if (new TextEncoder().encode(body).length > 8 * 1024 * 1024)
    throw new Error('对话内容过长，请先清空历史对话')
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(new DOMException('AI 服务响应超时', 'TimeoutError')),
    60_000,
  )
  try {
    const response = await fetch(ai.endpoint.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(ai.apiKey && { Authorization: 'Bearer ' + ai.apiKey }),
        Accept: 'text/event-stream',
      },
      body,
      signal: AbortSignal.any([signal, controller.signal]),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
    if (!response.ok) {
      void response.body?.cancel().catch(() => {})
      throw new Error('AI 服务请求失败（HTTP ' + response.status + '）')
    }
    return readChatEventStream(response, {
      idleTimeoutMs: 60_000,
      totalTimeoutMs: 600_000,
      maxBytes: 16 * 1024 * 1024,
      maxEventBytes: 1024 * 1024,
      signal,
      onAbort: (reason) => controller.abort(reason),
    })
  } finally {
    clearTimeout(timer)
  }
}

export async function complete(
  ai: Connection,
  system: string,
  messages: Message[],
  signal: AbortSignal,
  onText: (text: string) => void,
  onUsage: (tokens: number) => void,
) {
  const state = new ChatCompletionState()
  const stream = await openStream(
    ai,
    JSON.stringify({
      model: ai.model,
      messages: [
        { role: 'system', content: system },
        ...messages.map(({ id, ...message }) => {
          if (!id) throw new Error('消息缺少标识')
          return message
        }),
      ],
      stream: true,
      tools: funcsTools,
      stream_options: { include_usage: true },
    }),
    signal,
  )
  let text = ''
  let reasoning = ''
  const parts = new Map<number, OpenAI.Chat.ChatCompletionMessageFunctionToolCall>()
  let calls: OpenAI.Chat.ChatCompletionMessageFunctionToolCall[] = []
  for await (const event of stream) {
    const chunk = state.accept(event)
    signal.throwIfAborted()
    if (chunk.usage?.total_tokens) onUsage(chunk.usage.total_tokens)
    const choice = chunk.choices[0]
    if (!choice) continue
    const { delta } = choice
    if ('reasoning_content' in delta && typeof delta.reasoning_content === 'string') {
      reasoning += delta.reasoning_content
      if (!text) onText('__think__' + reasoning)
    }
    if (delta.content) {
      text += delta.content
      onText(answerText(text))
    }
    if (delta.tool_calls?.length) calls = appendToolCalls(parts, delta.tool_calls)
  }
  signal.throwIfAborted()
  if (
    !calls.every(isCompleteFunctionToolCall) ||
    new Set(calls.map((c) => c.id)).size !== calls.length
  )
    throw new Error('工具调用信息不完整或重复')
  const content = answerText(text)
  state.complete(content, calls.length, signal.aborted)
  return { content, calls }
}
