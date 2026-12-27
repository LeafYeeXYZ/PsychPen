import init, { cut } from 'jieba-wasm'

import type { WorkerReply } from '../calculates/task'
import { wordCloudList, type WordJob, type WordList } from './wordCloud'

async function collect(job: WordJob): Promise<WorkerReply<WordList>> {
  try {
    if (job.split) await init()
    return { result: wordCloudList(job, job.split ? (text) => cut(text, true) : undefined) }
  } catch (error) {
    return { error: error instanceof Error ? error.message : '无法统计词频，请检查文本与过滤规则' }
  }
}

globalThis.addEventListener('message', ({ data }: MessageEvent<WordJob>) => {
  void collect(data).then((reply) => globalThis.postMessage(reply))
})
