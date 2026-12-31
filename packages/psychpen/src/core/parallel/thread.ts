import type { Request } from './jobs.ts'
import { processor } from './processor.ts'
import type { Init, Port } from './sync.ts'

interface Receiver<T> {
  on(event: 'message', fn: (value: T) => void): void
}
declare const process: {
  getBuiltinModule(name: 'worker_threads'): {
    parentPort: Receiver<Init & { port: Port & Receiver<Request> }>
  }
}
process.getBuiltinModule('worker_threads').parentPort.on('message', ({ port, signal }) => {
  const compute = processor()
  port.on('message', (request) => {
    try {
      port.postMessage(compute(request))
    } catch {
      port.postMessage(null)
    }
    Atomics.add(signal, 0, 1)
    Atomics.notify(signal, 0)
  })
})
