import { remaining, type Plan, type Request, type Output } from '#psychpen-parallel'

import { getLanguage } from '../locale'

function computeWorker() {
  const worker = new Worker(new URL('./compute.worker.ts', import.meta.url), {
    type: 'module',
    name: 'psychpen-' + getLanguage(),
  })
  let pending: ((value: Output | null) => void) | undefined
  function finish(value: Output | null) {
    pending?.(value)
    pending = undefined
  }
  worker.addEventListener('message', ({ data }: MessageEvent<Output | null>) => finish(data))
  worker.addEventListener('error', (event) => {
    event.preventDefault()
    finish(null)
  })
  worker.addEventListener('messageerror', () => finish(null))
  function send(request: Request) {
    return new Promise<Output | null>((resolve) => {
      const timer = setTimeout(() => finish(null), 30000)
      pending = (result) => {
        clearTimeout(timer)
        resolve(result)
      }
      // Retain the input for local retry if a nested Worker cannot run.
      try {
        worker.postMessage(request)
      } catch {
        finish(null)
      }
    })
  }
  return {
    send,
    close() {
      finish(null)
      worker.terminate()
    },
  }
}

export async function runParallel<T>(plan: Plan<T>): Promise<T> {
  const pool: ReturnType<typeof computeWorker>[] = []
  let failed = false
  try {
    let step = plan.next()
    while (!step.done) {
      const phase = step.value
      if (!failed) {
        try {
          while (pool.length < phase.workers) pool.push(computeWorker())
        } catch {
          failed = true
        }
      }
      if (!failed) {
        await Promise.all(
          pool.slice(0, phase.workers).map(async (worker) => {
            let first = true
            while (!failed) {
              const task = phase.next()
              if (!task) break
              const result = await worker.send({
                input: task.input,
                model: first ? phase.model : undefined,
              })
              if (result === null) failed = true
              task.finish(result)
              first = false
            }
          }),
        )
      }
      if (failed) remaining(phase)
      step = plan.next()
    }
    return step.value
  } finally {
    failed = true
    for (const worker of pool) worker.close()
  }
}
