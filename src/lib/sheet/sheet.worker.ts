import { tx } from '../locale'
import { parseSheet, exportSheet } from './index'
import type { SheetJob } from './load'

async function processFile(job: SheetJob) {
  try {
    if ('file' in job) {
      const result = await parseSheet(await job.file.arrayBuffer(), job.type)
      globalThis.postMessage({ result })
    } else {
      const result = await exportSheet(job.rows, job.type, job.filename)
      globalThis.postMessage({ result }, { transfer: [result.buffer] })
    }
  } catch (cause) {
    globalThis.postMessage({
      error:
        cause instanceof Error
          ? cause.message
          : tx('表格处理失败', 'Spreadsheet processing failed'),
    })
  }
}
globalThis.addEventListener('message', ({ data }: MessageEvent<SheetJob>) => void processFile(data))
