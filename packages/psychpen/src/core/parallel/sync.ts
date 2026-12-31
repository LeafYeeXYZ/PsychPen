import { remaining, type Output, type Phase, type Plan, type Request, type Task } from './jobs.ts'

// The package must type-check without Node or DOM declarations.
export interface Port {
  postMessage(request: Request | Output | null): void
  close(): void
}
export type Init = { port: Port; signal: Int32Array }
interface Thread {
  postMessage(init: Init, transfer: Port[]): void
  on(event: 'error', handler: () => void): void
  terminate(): unknown
}
interface Runtime {
  Worker: new (path: string, options: { execArgv: string[] }) => Thread
  MessageChannel: new () => { port1: Port; port2: Port }
  receiveMessageOnPort(port: Port): { message: Output | null } | undefined
}
declare const process: {
  getBuiltinModule?(name: 'worker_threads'): Runtime
  getBuiltinModule?(name: 'fs'): { existsSync(path: string): boolean }
  getBuiltinModule?(name: 'url'): { fileURLToPath(url: string): string }
}
type Slot = { worker: Thread; port: Port; task?: Task; started: number }

function pool() {
  const url = (import.meta as { url?: string }).url
  if (
    !url?.startsWith('file:') ||
    !/\/sync\.(ts|js)$/.test(url) ||
    typeof process === 'undefined' ||
    !process.getBuiltinModule ||
    typeof SharedArrayBuffer === 'undefined'
  )
    return
  const runtime = process.getBuiltinModule('worker_threads')
  if (!runtime?.receiveMessageOnPort || !runtime.MessageChannel || !runtime.Worker) return
  const path = process
    .getBuiltinModule('url')
    .fileURLToPath(url.replace(/sync\.(ts|js)$/, 'thread.$1'))
  if (!process.getBuiltinModule('fs').existsSync(path)) return
  // Only the wake-up counter is shared. Results travel through independent ports.
  const signal = new Int32Array(new SharedArrayBuffer(4))
  const slots: Slot[] = []
  function close() {
    for (const { worker, port } of slots) {
      port.close()
      void worker.terminate()
    }
  }
  function run(phase: Phase) {
    const { workers, model } = phase
    let failed = false
    function send(slot: Slot, initial: boolean) {
      slot.task = phase.next()
      if (!slot.task) return
      slot.started = Date.now()
      try {
        slot.port.postMessage({ model: initial ? model : undefined, input: slot.task.input })
      } catch {
        failed = true
      }
    }
    try {
      while (slots.length < workers) {
        const worker = new runtime.Worker(path, { execArgv: [] })
        const { port1, port2 } = new runtime.MessageChannel()
        slots.push({ worker, port: port1, started: 0 })
        // While blocked, detect import failures through the bounded wait below.
        worker.on('error', () => {})
        worker.postMessage({ port: port2, signal }, [port2])
      }
    } catch {
      failed = true
    }
    for (const slot of slots.slice(0, workers)) {
      if (failed) break
      send(slot, true)
    }
    while (!failed) {
      const version = Atomics.load(signal, 0)
      let pending = false
      for (const slot of slots) {
        if (!slot.task) continue
        let reply
        try {
          reply = runtime.receiveMessageOnPort(slot.port)
        } catch {
          failed = true
          break
        }
        if (reply) {
          if (reply.message === null) {
            failed = true
            break
          }
          slot.task.finish(reply.message)
          send(slot, false)
        } else if (Date.now() - slot.started > 30000) {
          failed = true
          break
        }
        if (slot.task) pending = true
      }
      if (!failed && !pending) return true
      if (!failed) {
        try {
          Atomics.wait(signal, 0, version, 100)
        } catch {
          failed = true
        }
      }
    }
    for (const slot of slots) slot.task?.finish(null)
    return false
  }
  return { run, close }
}

export function runSync<T>(plan: Plan<T>): T {
  let group: ReturnType<typeof pool>
  try {
    let step = plan.next()
    if (!step.done) {
      try {
        group = pool()
      } catch {
        /* Runtime lacks synchronous worker support. */
      }
    }
    while (!step.done) {
      if (!group?.run(step.value)) {
        group?.close()
        group = undefined
        remaining(step.value)
      }
      step = plan.next()
    }
    return step.value
  } finally {
    group?.close()
  }
}
