import { processor, type Request } from '#psychpen-parallel'

import '../locale'

const compute = processor()
globalThis.addEventListener('message', ({ data }: MessageEvent<Request>) => {
  try {
    const result = compute(data)
    const buffer = result instanceof Float64Array ? result.buffer : result.fit?.posterior.buffer
    globalThis.postMessage(result, { transfer: buffer ? [buffer] : [] })
  } catch {
    globalThis.postMessage(null)
  }
})
