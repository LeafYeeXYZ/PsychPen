import type OpenAI from 'openai'

import { tx } from '../lib/locale'
import type { ToolDisplay } from '../tools/executeTool'
import { funcsTools } from '../tools/tools'
import { requestByteLimit } from './budget'
import { ChatCompletionState, type CompletionUsage } from './completionState'
import type { ContextMetadata } from './history'
import { modelProtocol } from './providers'
import { ResponseEvents, responseBody } from './responses'
import { readChatEventStream } from './stream'
import { appendToolCalls, isCompleteFunctionToolCall } from './toolCalls'

export type Message = OpenAI.ChatCompletionMessageParam &
  ContextMetadata & { id: string; display?: ToolDisplay }

export function answerText(text: string) {
  return text.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim()
}

export interface Connection {
  endpoint: string
  apiKey: string
  model: string
}

const requestIssues = {
  get context() {
    return tx(
      '对话超出模型的上下文长度，请缩短输入或减少分析变量',
      'The context is too long. Shorten the message or select fewer variables.',
    )
  },
  get tools() {
    return tx(
      '请确认所选模型支持工具调用及其参数格式',
      'Check that the model supports tool calls and the specified parameters.',
    )
  },
  get usage() {
    return tx('当前接口不支持流式用量统计', 'This endpoint does not support streaming usage.')
  },
}

function classifyRequestError(value: unknown): keyof typeof requestIssues | undefined {
  if (!value || typeof value !== 'object' || !('error' in value)) return
  const error = value.error
  const detail = error && typeof error === 'object' ? error : {}
  const code = 'code' in detail ? detail.code : undefined
  const param = 'param' in detail ? detail.param : undefined
  if (code === 'context_length_exceeded' || code === 'context_window_exceeded') return 'context'
  if (
    code === 'invalid_function_parameters' ||
    (typeof param === 'string' && /^tools\b/.test(param))
  )
    return 'tools'
  if (param != null && param !== 'stream_options' && param !== 'stream_options.include_usage')
    return
  if (param && (code === 'unsupported_parameter' || code === 'unknown_parameter')) return 'usage'
  const message = 'message' in detail ? detail.message : error
  if (typeof message !== 'string') return
  const reason = message.trim().toLowerCase().replace(/['"]/g, '')
  if (
    /^(?:json: )?(?:unknown field|unrecognized request argument supplied|unsupported parameter):?\s*stream_options(?:\.include_usage)?(?:\s|[.,:]?$)/.test(
      reason,
    ) ||
    /^stream_options(?:\.include_usage)? is not supported\b/.test(reason)
  )
    return 'usage'
}

// Error bodies may expose keys, prompts or tool results. Surface only recognized issues.
async function readRequestIssue(response: Response, signal: AbortSignal) {
  if (!response.body) return
  if (response.status !== 400 && response.status !== 422) {
    void response.body.cancel().catch(() => {})
    return
  }
  const reader = response.body.getReader()
  const cancel = () => void reader.cancel().catch(() => {})
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const bytes = new Uint8Array(8192)
    let length = 0
    while (!signal.aborted) {
      const { done, value } = await reader.read()
      if (done) {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length))
        return classifyRequestError(JSON.parse(text))
      }
      if (length + value.length > bytes.length) return
      bytes.set(value, length)
      length += value.length
    }
  } catch {
    // Fall back to the HTTP status for unreadable responses.
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
    reader.releaseLock()
  }
}

// Remember unsupported options per connection to avoid resending long histories.
const withoutUsage = new WeakSet<Connection>()

async function openStream(
  ai: Connection,
  body: string,
  signal: AbortSignal,
  canRetryWithoutUsage: boolean,
  responses: boolean,
) {
  if (new TextEncoder().encode(body).length > requestByteLimit)
    throw new Error(
      tx(
        '对话内容过长，请先清空历史对话',
        'This chat is too long. Clear the history and try again.',
      ),
    )
  const controller = new AbortController()
  const timer = setTimeout(
    () =>
      controller.abort(
        new DOMException(tx('AI 服务响应超时', 'The AI service timed out.'), 'TimeoutError'),
      ),
    60_000,
  )
  const requestSignal = AbortSignal.any([signal, controller.signal])
  const send = (payload: string) =>
    fetch(ai.endpoint.replace(/\/+$/, '') + (responses ? '/responses' : '/chat/completions'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(ai.apiKey && { Authorization: 'Bearer ' + ai.apiKey }),
        Accept: 'text/event-stream',
      },
      body: payload,
      signal: requestSignal,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
  try {
    requestSignal.throwIfAborted()
    let response = await send(body)
    while (!response.ok) {
      const issue = await readRequestIssue(response, requestSignal)
      requestSignal.throwIfAborted()
      if (issue !== 'usage' || !canRetryWithoutUsage) {
        const hint = issue ? tx('。{0}', '. {0}', requestIssues[issue]) : ''
        throw new Error(
          tx(
            'AI 服务请求失败（HTTP {0}）{1}',
            'AI request failed (HTTP {0}){1}',
            response.status,
            hint,
          ),
        )
      }
      const fallback: { stream_options?: unknown } = JSON.parse(body)
      delete fallback.stream_options
      canRetryWithoutUsage = false
      response = await send(JSON.stringify(fallback))
      if (response.ok) withoutUsage.add(ai)
    }
    return readChatEventStream(response, {
      responses,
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
  messages: OpenAI.ChatCompletionMessageParam[],
  signal: AbortSignal,
  onText: ((text: string) => void) | undefined,
  onUsage: (usage: CompletionUsage) => void,
  purpose: 'reply' | 'compaction' | 'private' = 'reply',
) {
  const tools = purpose === 'private' ? undefined : funcsTools
  const state = new ChatCompletionState()
  const compressing = purpose === 'compaction'
  const protocol = modelProtocol(ai.endpoint, ai.model)
  const responses = protocol.responses ? new ResponseEvents() : undefined
  const includeUsage = !responses && !withoutUsage.has(ai)
  const stream = await openStream(
    ai,
    JSON.stringify(
      responses
        ? responseBody(ai.model, system, messages, tools ?? [], compressing)
        : {
            ...protocol.chat,
            model: ai.model,
            messages: [{ role: 'system', content: system }, ...messages],
            stream: true,
            tools,
            stream_options: includeUsage ? { include_usage: true } : undefined,
            tool_choice: compressing ? 'none' : undefined,
          },
    ),
    signal,
    !compressing && includeUsage,
    Boolean(responses),
  )
  let text = ''
  let reasoning = ''
  const parts = new Map<number, OpenAI.Chat.ChatCompletionMessageFunctionToolCall>()
  let calls: OpenAI.Chat.ChatCompletionMessageFunctionToolCall[] = []
  for await (const event of stream) {
    const chunk = state.accept(responses ? responses.accept(event) : event)
    signal.throwIfAborted()
    const choice = chunk.choices[0]
    if (!choice) continue
    const { delta } = choice
    if (onText && 'reasoning_content' in delta && typeof delta.reasoning_content === 'string') {
      reasoning += delta.reasoning_content
      if (!text) onText('__think__' + reasoning)
    }
    if (delta.content) {
      text += delta.content
      onText?.(answerText(text))
    }
    if (delta.tool_calls?.length) calls = appendToolCalls(parts, delta.tool_calls)
  }
  signal.throwIfAborted()
  if (
    !calls.every(isCompleteFunctionToolCall) ||
    new Set(calls.map((c) => c.id)).size !== calls.length
  )
    throw new Error(tx('工具调用信息不完整或重复', 'Incomplete or duplicate tool calls.'))
  const content = answerText(text)
  state.complete(content, calls.length, signal.aborted)
  onUsage(compressing ? { ...state.usage, purpose } : state.usage)
  if (compressing && calls.length)
    throw new Error(
      tx('压缩对话时不可调用工具', 'Tools are disabled during conversation summarization.'),
    )
  responses?.remember(ai.model, calls)
  return { content, calls }
}
