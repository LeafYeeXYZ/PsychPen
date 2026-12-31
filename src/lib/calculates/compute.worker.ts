import { processor, type Request } from '#psychpen-parallel'

import '../locale'

const compute = processor()
let replies: MessagePort
globalThis.addEventListener('message', ({ data, ports }: MessageEvent<Request>) => {
  replies ??= ports[0]
  try {
    const result = compute(data)
    const buffer = result instanceof Float64Array ? result.buffer : result.fit?.posterior.buffer
    replies.postMessage(result, { transfer: buffer ? [buffer] : [] })
  } catch {
    replies.postMessage(null)
  }
})
