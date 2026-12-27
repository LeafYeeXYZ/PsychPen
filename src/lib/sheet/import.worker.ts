import type { ImportTypes } from './formats'
import { importSheet } from './index'

type Job = { file: File; type: ImportTypes }

async function parse({ file, type }: Job) {
  try {
    const result = await importSheet(await file.arrayBuffer(), type)
    globalThis.postMessage({ result })
  } catch (cause) {
    globalThis.postMessage({ error: cause instanceof Error ? cause.message : '文件读取失败' })
  }
}

globalThis.addEventListener('message', ({ data }: MessageEvent<Job>) => void parse(data))
