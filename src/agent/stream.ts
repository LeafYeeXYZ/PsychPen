import { tx } from '../lib/locale'
class ResponseTooLargeError extends Error {
  constructor() {
    super(tx('聊天响应超过大小限制', 'The response exceeded the size limit.'))
  }
}
type ChatStreamValidationOptions = {
  responses?: boolean
  idleTimeoutMs?: number
  totalTimeoutMs?: number
  maxBytes?: number
  maxEventBytes?: number
  signal?: AbortSignal
  onAbort?: (reason: unknown) => void
}

function createStreamTimeoutError(message = 'Chat stream timed out'): DOMException {
  return new DOMException(message, 'TimeoutError')
}

function isValidTimeout(ms: number | undefined): ms is number {
  return typeof ms === 'number' && Number.isFinite(ms)
}

const DONE = '[DONE]'
const DONE_EVENT = Symbol('DONE_EVENT')

type ParsedStreamEvent = typeof DONE_EVENT | { value: unknown }

function parseEventData(data: string): ParsedStreamEvent {
  if (data === DONE) return DONE_EVENT
  try {
    return { value: JSON.parse(data) }
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new Error(tx('聊天响应包含无效 JSON', 'The response contains invalid JSON.'), {
        cause: error,
      })
    throw error
  }
}

// Count raw bytes before decoding so an unterminated line cannot bypass the event limit.
function createChatStreamParser(maxEventBytes: number) {
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false })
  let decoderStarted = false
  let line = ''
  let hasLineBytes = false
  let previousCR: 'line' | 'separator' | undefined
  let eventBytes = 0
  let eventData: string[] = []
  let eventType = ''

  const addEventBytes = (bytes: number) => {
    eventBytes += bytes
    if (eventBytes > maxEventBytes) throw new ResponseTooLargeError()
  }

  const processLine = (text: string): ParsedStreamEvent | undefined => {
    if (!text) {
      eventBytes = 0
      if (eventType === 'error')
        throw new Error(tx('聊天服务返回了错误事件', 'The chat service returned an error.'))
      eventType = ''
      if (!eventData.length) return undefined
      const data = eventData.join('\n')
      eventData = []
      return parseEventData(data)
    }
    if (text.startsWith(':')) return undefined
    const colon = text.indexOf(':')
    const field = colon < 0 ? text : text.slice(0, colon)
    let value = colon < 0 ? '' : text.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'data') eventData.push(value)
    if (field === 'event') eventType = value
    return undefined
  }

  function* feed(chunk: Uint8Array): Generator<ParsedStreamEvent, void> {
    let start = 0
    for (let i = 0; i < chunk.length; i++) {
      const byte = chunk[i]
      if (previousCR !== undefined) {
        const precedingCR = previousCR
        previousCR = undefined
        if (byte === 0x0a) {
          if (precedingCR === 'line') addEventBytes(1)
          start = i + 1
          continue
        }
      }
      if (byte !== 0x0d && byte !== 0x0a) {
        if (eventBytes + i - start >= maxEventBytes) throw new ResponseTooLargeError()
        continue
      }

      // Blank separators count only toward the response limit, even when CRLF spans chunks.
      const hasContent = hasLineBytes || i > start
      if (hasContent) addEventBytes(i + 1 - start)
      if (hasContent || !decoderStarted) {
        line += decoder.decode(chunk.subarray(start, i + 1), { stream: true }).slice(0, -1)
        decoderStarted = true
      }
      const event = processLine(line)
      if (byte === 0x0d) previousCR = line ? 'line' : 'separator'
      line = ''
      hasLineBytes = false
      start = i + 1
      if (event !== undefined) yield event
    }
    if (start < chunk.length) {
      addEventBytes(chunk.length - start)
      hasLineBytes = true
      line += decoder.decode(chunk.subarray(start), { stream: true })
      decoderStarted = true
    }
  }

  const finish = (responseCompleted = false): typeof DONE_EVENT => {
    const tail = line + decoder.decode()
    if (tail) processLine(tail)
    const last = processLine('')
    if (last !== DONE_EVENT && (!responseCompleted || last !== undefined))
      throw new Error(
        tx('聊天 SSE 响应意外中断，未收到 DONE', 'The response stream ended before DONE.'),
      )
    return DONE_EVENT
  }

  return { feed, finish }
}

/**
 * Yield parsed SSE events subject to byte limits, idle and total timeouts, and cancellation.
 * 逐个返回解析后的 SSE 事件，支持字节上限、空闲超时、总超时和取消。
 */
export async function* readChatEventStream(
  response: Response,
  options: ChatStreamValidationOptions = {},
): AsyncGenerator<unknown, void> {
  if (!response.body) {
    throw new Error(tx('聊天服务返回了空响应流', 'The response stream is empty.'))
  }

  const reader = response.body.getReader()
  const { maxBytes = Infinity, maxEventBytes = Infinity } = options
  const totalTimeoutMs = isValidTimeout(options.totalTimeoutMs) ? options.totalTimeoutMs : undefined
  const idleTimeoutMs = isValidTimeout(options.idleTimeoutMs) ? options.idleTimeoutMs : undefined
  const parser = createChatStreamParser(maxEventBytes)
  let responseCompleted = false

  let closed = false
  let completed = false
  let hasTerminalError = false
  let terminalError: unknown
  let totalTimer: ReturnType<typeof setTimeout> | undefined
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  let rejectPendingRead: ((reason: unknown) => void) | null = null
  let receivedBytes = 0

  const clearIdleTimer = () => {
    if (idleTimer !== undefined) {
      clearTimeout(idleTimer)
      idleTimer = undefined
    }
  }

  const onSignalAbort = () => {
    fail(
      options.signal?.reason ??
        new DOMException(tx('聊天请求已取消', 'Chat request canceled.'), 'AbortError'),
    )
  }

  const close = (reason?: unknown) => {
    if (closed) return
    closed = true
    clearIdleTimer()
    if (totalTimer !== undefined) {
      clearTimeout(totalTimer)
      totalTimer = undefined
    }
    options.signal?.removeEventListener('abort', onSignalAbort)
    if (!completed) options.onAbort?.(reason)
    // Waiting for cancellation could block on another reader of a cloned response.
    void reader.cancel(reason).catch(() => {})
    reader.releaseLock()
  }

  const fail = (error: unknown) => {
    if (closed) return
    hasTerminalError = true
    terminalError = error
    close(error)
    const reject = rejectPendingRead
    rejectPendingRead = null
    reject?.(error)
  }

  const readChunk = (): Promise<ReadableStreamReadResult<Uint8Array>> => {
    if (hasTerminalError) return Promise.reject(terminalError)
    return new Promise<ReadableStreamReadResult<Uint8Array>>((resolve, reject) => {
      rejectPendingRead = reject
      reader.read().then(
        (chunk) => {
          if (rejectPendingRead === reject) rejectPendingRead = null
          resolve(chunk)
        },
        (error: unknown) => {
          if (rejectPendingRead === reject) rejectPendingRead = null
          reject(error)
        },
      )
    })
  }

  try {
    if (options.signal?.aborted) {
      onSignalAbort()
      throw terminalError
    }
    if (totalTimeoutMs !== undefined && totalTimeoutMs <= 0) {
      fail(createStreamTimeoutError('Chat stream timed out'))
      throw terminalError
    }
    options.signal?.addEventListener('abort', onSignalAbort, { once: true })
    if (totalTimeoutMs !== undefined) {
      totalTimer = setTimeout(() => {
        fail(createStreamTimeoutError('Chat stream timed out'))
      }, totalTimeoutMs)
    }

    while (true) {
      if (hasTerminalError) throw terminalError
      if (idleTimeoutMs !== undefined && idleTimer === undefined) {
        if (idleTimeoutMs <= 0) {
          const timeoutError = createStreamTimeoutError('Chat stream idle timed out')
          fail(timeoutError)
          throw timeoutError
        }
        idleTimer = setTimeout(() => {
          fail(createStreamTimeoutError('Chat stream idle timed out'))
        }, idleTimeoutMs)
      }

      let chunkResult: ReadableStreamReadResult<Uint8Array>
      try {
        chunkResult = await readChunk()
      } catch (error) {
        if (hasTerminalError) throw terminalError
        const finalError = options.signal?.aborted ? options.signal.reason : error
        fail(finalError)
        throw finalError
      }

      // Keepalive comments count as activity. Empty chunks must not defeat the idle timeout.
      if (chunkResult.done || chunkResult.value.byteLength > 0) {
        clearIdleTimer()
      }
      if (hasTerminalError) throw terminalError

      if (chunkResult.done) {
        parser.finish(responseCompleted)
        completed = true
        return
      }

      receivedBytes += chunkResult.value.byteLength
      if (receivedBytes > maxBytes) {
        const sizeError = new ResponseTooLargeError()
        fail(sizeError)
        throw sizeError
      }

      for (const event of parser.feed(chunkResult.value)) {
        if (event === DONE_EVENT) {
          completed = true
          return
        }
        if (
          options.responses &&
          event.value &&
          typeof event.value === 'object' &&
          'type' in event.value &&
          event.value.type === 'response.completed'
        )
          responseCompleted = true
        yield event.value
        if (hasTerminalError) throw terminalError
      }
    }
  } finally {
    close(options.signal?.reason)
  }
}
