import { runWorker } from '../calculates/task'
import { downloadFile } from '../download'
import { ImportTypes, type ExportTypes } from './formats'
import type { Sheet } from './index'

export type SheetJob =
  | { file: File; type: ImportTypes }
  | { rows: Sheet['rows']; type: ExportTypes; filename: string }

function worker() {
  return new Worker(new URL('./sheet.worker.ts', import.meta.url), { type: 'module' })
}

export const exampleNames = ['demo', 'mixed', 'profiles', 'questionnaire', 'practice'] as const
export type Example = (typeof exampleNames)[number]
export const examples: Record<Example, { label: string; hint: string }> = {
  practice: { label: '统计练习', hint: '240 行 · 三次测量、量表题目与评分模拟数据' },
  questionnaire: { label: '量表计分与追踪', hint: '12 行 · 6 名被试，含缺失、越界和重复时点' },
  demo: { label: '综合示例', hint: '300 行 · 阅读与学习模拟数据，含三个组和九道题' },
  mixed: { label: '多层与追踪', hint: '169 行 · 36 名被试的模拟长表' },
  profiles: { label: '潜在剖面', hint: '180 行 · 两个连续指标与活动文本模拟数据' },
}

export async function loadRows(file?: File, signal?: AbortSignal, example: Example = 'demo') {
  signal?.throwIfAborted()
  if (!file) {
    const name = example + '.csv'
    const response = await fetch('/' + name, { signal })
    if (!response.ok) throw new Error('示例数据加载失败')
    file = new File([await response.blob()], name)
  }
  const ext = file.name.split('.').pop()?.toLowerCase()
  const type = Object.values(ImportTypes).find((name) => name === ext)
  if (!type) throw new Error('不支持该文件格式，请选择下方列出的格式')
  const large = file.size > 1024 * 1024
  // Node 中的测试和工具直接使用同一解析器，浏览器产物只在 Worker 中打包。
  const job: SheetJob = { file, type }
  const sheet = import.meta.env.SSR
    ? await (await import('./index')).parseSheet(await file.arrayBuffer(), type)
    : await runWorker<Sheet>(worker, job, signal ?? new AbortController().signal)
  signal?.throwIfAborted()
  return { ...sheet, large }
}

export async function encodeSheet(
  rows: Sheet['rows'],
  type: ExportTypes,
  filename: string,
  signal: AbortSignal,
) {
  const job: SheetJob = { rows, type, filename }
  return runWorker<Uint8Array<ArrayBuffer>>(worker, job, signal)
}
export async function downloadSheet(
  rows: Sheet['rows'],
  type: ExportTypes,
  filename: string,
  signal: AbortSignal,
) {
  const bytes = await encodeSheet(rows, type, filename, signal)
  signal.throwIfAborted()
  downloadFile(new Blob([bytes], { type: 'application/octet-stream' }), filename + '.' + type)
}
