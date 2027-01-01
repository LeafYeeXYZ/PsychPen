import { tx } from '../lib/locale'
import type { ToolDisplay } from '../tools/executeTool'
import { funcsTools } from '../tools/tools'
import { requestByteLimit } from './budget'
import type { ContextMetadata } from './history'
import { findProvider, type Connection } from './providers'
import {
  inputItems,
  contextFor,
  readResponse,
  type ChatMessage,
  type CompletionUsage,
} from './responses'
import { readChatEventStream } from './stream'

export type Message = ChatMessage & ContextMetadata & { id: string; display?: ToolDisplay }

const stateless = new WeakSet<Connection>()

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
}

function classifyRequestError(value: unknown) {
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
  if (param != null && param !== 'previous_response_id') return
  const raw = 'message' in detail ? detail.message : error
  const message = typeof raw === 'string' ? raw : ''
  if (
    code === 'previous_response_not_found' ||
    code === 'invalid_previous_response_id' ||
    /previous response (?:with id .+ )?(?:was )?(?:not found|expired)/i.test(message)
  )
    return 'expired'
  if (param === 'previous_response_id' || /\bprevious_response_id\b/i.test(message)) {
    if (
      code === 'unsupported_parameter' ||
      code === 'unknown_parameter' ||
      /not supported|unsupported|unknown|unrecognized|stateless/i.test(message)
    )
      return 'unsupported'
    if (param || /invalid|not found|expired/i.test(message)) return 'expired'
  }
}

class RequestError extends Error {
  readonly issue: ReturnType<typeof classifyRequestError>
  constructor(status: number, issue: RequestError['issue']) {
    const hint =
      issue === 'tools' || issue === 'context' ? tx('。{0}', '. {0}', requestIssues[issue]) : ''
    super(tx('AI 服务请求失败（HTTP {0}）{1}', 'AI request failed (HTTP {0}){1}', status, hint))
    this.issue = issue
  }
}

// Error bodies may expose keys, prompts or tool results. Surface only recognized issues.
async function readRequestIssue(response: Response, signal: AbortSignal) {
  if (!response.body) return
  if (![400, 404, 422].includes(response.status)) {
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

async function openStream(ai: Connection, body: string, signal: AbortSignal) {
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
  try {
    requestSignal.throwIfAborted()
    const response = await fetch(ai.endpoint.replace(/\/+$/, '') + '/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + ai.apiKey,
        Accept: 'text/event-stream',
      },
      body,
      signal: requestSignal,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
    if (!response.ok) {
      const issue = await readRequestIssue(response, requestSignal)
      requestSignal.throwIfAborted()
      throw new RequestError(response.status, issue)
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
  messages: ChatMessage[],
  signal: AbortSignal,
  onText: ((text: string) => void) | undefined,
  onUsage: (usage: CompletionUsage) => void,
  purpose: 'reply' | 'compaction' = 'reply',
) {
  const compressing = purpose === 'compaction'
  const last = messages.findLastIndex((m) => m.role === 'assistant')
  const fullHistory = findProvider(ai.endpoint)?.stateless || stateless.has(ai)
  const previous =
    !compressing && !fullHistory && last >= 0 ? contextFor(ai, messages[last])?.id : undefined
  const send = (id?: string) => {
    const input = id ? messages.slice(last + 1) : messages
    return openStream(
      ai,
      JSON.stringify({
        model: ai.model,
        instructions: system,
        input: input.flatMap((message) => inputItems(message, ai)),
        previous_response_id: id,
        reasoning: ai.effort && ai.effort !== 'default' ? { effort: ai.effort } : undefined,
        stream: true,
        tools: funcsTools,
        tool_choice: compressing ? 'none' : undefined,
        store: compressing && !fullHistory ? false : undefined,
      }),
      signal,
    )
  }
  const stream = await send(previous).catch((error: unknown) => {
    if (!previous || !(error instanceof RequestError)) throw error
    if (error.issue === 'unsupported') stateless.add(ai)
    else if (error.issue !== 'expired') throw error
    return send()
  })
  const { content, calls, usage, id, items } = await readResponse(stream, signal, onText)
  onUsage(compressing ? { ...usage, purpose } : usage)
  if (compressing && calls.length)
    throw new Error(
      tx('压缩对话时不可调用工具', 'Tools are disabled during conversation summarization.'),
    )
  return { content, calls, context: { id, items } }
}
