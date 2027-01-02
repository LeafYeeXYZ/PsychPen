import { readSheet, writeSheet } from 'psychpen/sheet'

import { tx } from '../locale'
import type { SheetJob } from './load'

async function processFile(job: SheetJob) {
  try {
    if ('file' in job) {
      const result = await readSheet(job.file, job.type)
      globalThis.postMessage({ result })
    } else {
      // Filtering can remove the only record carrying a sparse column. Restore the
      // header on the worker's first row, using null so JSON keeps empty fields.
      const first = job.rows[0]
      if (first && job.header)
        job.rows[0] = Object.fromEntries(
          job.header.map((name) => [
            name,
            Object.hasOwn(first, name) ? (first[name] ?? null) : null,
          ]),
        )
      const result = await writeSheet(job.rows, job.type, job.filename)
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
