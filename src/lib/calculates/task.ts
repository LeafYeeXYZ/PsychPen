const engines = new WeakMap<AbortSignal, string>()
export function trackEngine(signal: AbortSignal, engine: string) {
  engines.set(signal, engine)
}
export function engineFor(signal: AbortSignal) {
  return engines.get(signal)
}

let workers = 0
export function activeWorkers() {
  return workers
}

const reporters = new WeakMap<AbortSignal, (label: string) => void>()

export function trackTask(signal: AbortSignal, report: (label: string) => void) {
  reporters.set(signal, report)
  return () => reporters.delete(signal)
}

export function progressFor(signal: AbortSignal) {
  return reporters.get(signal)
}

export type WorkerReply<T> = { result: T } | { error: string } | { progress: string }

/** 只把本次分析需要的列传给 Worker。任务结束时同步移除监听和释放实例。 */
export async function runWorker<T>(
  start: () => Worker,
  input: unknown,
  signal: AbortSignal,
  transfer: Transferable[] = [],
) {
  signal.throwIfAborted()
  const worker = start()
  workers++
  const { promise, resolve, reject } = Promise.withResolvers<T>()
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  try {
    signal.addEventListener('abort', () => reject(signal.reason), options)
    if (typeof window !== 'undefined')
      window.addEventListener(
        'pagehide',
        () => reject(new DOMException('已离开页面', 'AbortError')),
        options,
      )
    worker.addEventListener(
      'message',
      ({ data }: MessageEvent<WorkerReply<T>>) => {
        if (
          !data ||
          typeof data !== 'object' ||
          (!('error' in data) && !('progress' in data) && !('result' in data))
        ) {
          reject(new Error('计算模块返回了无法识别的结果'))
          return
        }
        if ('error' in data) reject(new Error(data.error))
        else if ('progress' in data) progressFor(signal)?.(data.progress)
        else resolve(data.result)
      },
      options,
    )
    worker.addEventListener(
      'error',
      (event) => reject(new Error(event.message || '计算模块加载失败')),
      options,
    )
    worker.addEventListener('messageerror', () => reject(new Error('计算结果传输失败')), options)
    worker.postMessage(input, transfer)
    return await promise
  } finally {
    listeners.abort()
    worker.terminate()
    workers--
  }
}
