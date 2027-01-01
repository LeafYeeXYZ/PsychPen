import type { WorkerReply } from '../calculates/task'
import { tx } from '../locale'
import type { DocumentInput } from './content'
import { createWord } from './word'

async function processDocument(data: DocumentInput) {
  let reply: WorkerReply<Blob>
  try {
    const file = new Blob([await createWord(data)], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    reply = { result: file }
  } catch (e) {
    reply = {
      error:
        e instanceof Error
          ? e.message
          : tx('Word 文件生成失败', 'Could not create the Word document.'),
    }
  }
  globalThis.postMessage(reply)
}
globalThis.addEventListener(
  'message',
  ({ data }: MessageEvent<DocumentInput>) => void processDocument(data),
)
