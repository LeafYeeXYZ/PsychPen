import type { WorkerReply } from '../calculates/task'
import type { DocumentInput } from './content'
import { createWord } from './word'

globalThis.addEventListener('message', ({ data }: MessageEvent<DocumentInput>) => {
  let reply: WorkerReply<Blob>
  try {
    const file = new Blob([createWord(data)], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    reply = { result: file }
  } catch (e) {
    reply = { error: e instanceof Error ? e.message : 'Word 文件生成失败' }
  }
  globalThis.postMessage(reply)
})
