import { z } from 'zod'

import { tx } from '../../lib/locale'
import type { DataRow, Variable } from '../../types'
import { SANDBOX_LIMITS } from './limits'
import { SANDBOX_PATH } from './paths'

const MessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('ready') }),
  z.strictObject({ type: z.literal('done'), value: z.string().max(SANDBOX_LIMITS.resultLength) }),
  z.strictObject({ type: z.literal('failed'), error: z.string().max(SANDBOX_LIMITS.errorLength) }),
])
const MAX_CONCURRENT_EXECUTIONS = 3
let activeExecutions = 0
const waitingExecutions: (() => void)[] = []

function acquireExecutionSlot(signal?: AbortSignal): Promise<() => void> {
  signal?.throwIfAborted()
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      const index = waitingExecutions.indexOf(start)
      if (index !== -1) waitingExecutions.splice(index, 1)
      reject(signal?.reason)
    }
    const start = () => {
      signal?.removeEventListener('abort', onAbort)
      activeExecutions++
      let released = false
      resolve(() => {
        if (released) return
        released = true
        activeExecutions--
        waitingExecutions.shift()?.()
      })
    }
    if (activeExecutions < MAX_CONCURRENT_EXECUTIONS) {
      start()
    } else {
      waitingExecutions.push(start)
      signal?.addEventListener('abort', onAbort, { once: true })
    }
  })
}

/**
 * Run code in isolation or reject if unavailable. The timeout is in seconds.
 * 在隔离环境中执行代码，若无法隔离则拒绝执行。超时时间以秒为单位。
 */
export async function executeIsolated(
  code: string,
  rows: DataRow[],
  vars: Variable[],
  timeout = 15,
  signal?: AbortSignal,
): Promise<string> {
  const release = await acquireExecutionSlot(signal)
  try {
    // Cancellation can race with resumption after a slot becomes available.
    signal?.throwIfAborted()
    return await new Promise<string>((resolve, reject) => {
      const frame = document.createElement('iframe')
      frame.hidden = true
      frame.setAttribute('sandbox', 'allow-scripts')
      frame.setAttribute('aria-hidden', 'true')
      frame.src = SANDBOX_PATH
      let port: MessagePort | undefined
      let active = true
      let started = false
      let requests = 0
      const finish = (value?: string, error?: unknown) => {
        if (!active) return
        active = false
        signal?.removeEventListener('abort', onAbort)
        window.removeEventListener('message', onConnect)
        clearTimeout(timer)
        // Removing the frame also discards its worker if the stop message is delayed.
        port?.postMessage('stop')
        port?.close()
        frame.remove()
        if (error !== undefined) reject(error)
        else resolve(value ?? '')
      }
      const onAbort = () =>
        finish(
          undefined,
          signal?.reason ??
            new DOMException(tx('已取消代码执行', 'Code execution canceled.'), 'AbortError'),
        )
      signal?.addEventListener('abort', onAbort, { once: true })
      const timer = setTimeout(
        () =>
          finish(
            undefined,
            new Error(
              tx(
                '代码执行超时，执行环境已终止',
                'Code timed out and the execution environment was closed.',
              ),
            ),
          ),
        Math.min(
          SANDBOX_LIMITS.maxTimeoutSeconds,
          Math.max(SANDBOX_LIMITS.minTimeoutSeconds, timeout),
        ) * 1000,
      )
      const onPortMessage = ({ data }: MessageEvent<unknown>) => {
        if (!active) return
        if (
          ++requests > SANDBOX_LIMITS.responseCount ||
          typeof data !== 'string' ||
          data.length > SANDBOX_LIMITS.responseLength
        ) {
          finish(
            undefined,
            new Error(tx('执行环境消息超过限制', 'Execution message exceeds the size limit.')),
          )
          return
        }
        let parsed
        try {
          parsed = MessageSchema.safeParse(JSON.parse(data))
        } catch {
          finish(
            undefined,
            new Error(tx('执行环境消息无效', 'Invalid message from the execution environment.')),
          )
          return
        }
        if (!parsed.success) {
          finish(
            undefined,
            new Error(tx('执行环境消息无效', 'Invalid message from the execution environment.')),
          )
          return
        }
        const message = parsed.data
        if (message.type === 'ready') {
          if (started) {
            finish(
              undefined,
              new Error(
                tx('重复初始化执行环境', 'Duplicate initialization of the execution environment.'),
              ),
            )
            return
          }
          started = true
          const request = JSON.stringify({ type: 'start', code, data: rows, vars })
          if (request.length > SANDBOX_LIMITS.requestLength) {
            finish(
              undefined,
              new Error(
                tx(
                  '数据过大，请先筛选或使用普通导出',
                  'Data too large. Filter rows or use standard export.',
                ),
              ),
            )
            return
          }
          port?.postMessage(request)
          return
        }
        if (message.type === 'failed') {
          finish(undefined, new Error(message.error))
        } else if (!started) {
          finish(
            undefined,
            new Error(tx('执行环境尚未就绪', 'The execution environment is not ready.')),
          )
        } else {
          finish(message.value)
        }
      }
      const onConnect = (event: MessageEvent<unknown>) => {
        if (
          !event.source ||
          event.source !== frame.contentWindow ||
          event.origin !== 'null' ||
          event.data !== SANDBOX_PATH ||
          event.ports.length !== 1
        ) {
          return
        }
        window.removeEventListener('message', onConnect)
        port = event.ports[0]
        port.addEventListener('message', onPortMessage)
        port.start()
      }
      window.addEventListener('message', onConnect)
      document.body.append(frame)
    })
  } finally {
    release()
  }
}
