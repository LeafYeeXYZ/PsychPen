import { runWorker } from '../calculates/task'
import { downloadFile } from '../download'
import { tx, getLanguage } from '../locale'
import { ImportTypes, type ExportTypes } from './formats'
import type { Sheet } from './index'

export type SheetJob =
  | { file: File; type: ImportTypes }
  | { rows: Sheet['rows']; type: ExportTypes; filename: string }

function worker() {
  return new Worker(new URL('./sheet.worker.ts', import.meta.url), {
    type: 'module',
    name: 'psychpen-' + getLanguage(),
  })
}

export const exampleNames = ['demo', 'mixed', 'profiles', 'questionnaire', 'practice'] as const
export type Example = (typeof exampleNames)[number]
export const examples: Record<
  Example,
  { label: string; hint: string; enLabel: string; enHint: string }
> = {
  practice: {
    enLabel: 'Statistics practice',
    enHint: '240 rows · Three occasions, scale items and ratings',
    label: '统计练习',
    hint: '240 行 · 三次测量、量表题目与评分模拟数据',
  },
  questionnaire: {
    enLabel: 'Scoring and follow-up',
    enHint: '12 rows · Missing, out-of-range and duplicate responses',
    label: '量表计分与追踪',
    hint: '12 行 · 6 名被试，含缺失、越界和重复时点',
  },
  demo: {
    enLabel: 'Reading and learning',
    enHint: '300 rows · Three groups and nine items',
    label: '综合示例',
    hint: '300 行 · 阅读与学习模拟数据，含三个组和九道题',
  },
  mixed: {
    enLabel: 'Multilevel and longitudinal data',
    enHint: '169 rows · Repeated measures for 36 participants',
    label: '多层与追踪',
    hint: '169 行 · 36 名被试的模拟长表',
  },
  profiles: {
    enLabel: 'Latent profiles',
    enHint: '180 rows · Two continuous indicators and activity labels',
    label: '潜在剖面',
    hint: '180 行 · 两个连续指标与活动文本模拟数据',
  },
}

export async function loadRows(file?: File, signal?: AbortSignal, example: Example = 'demo') {
  signal?.throwIfAborted()
  const translateExample = !file && getLanguage() === 'en'
  if (!file) {
    const name = example + '.csv'
    const response = await fetch('/' + name, { signal })
    if (!response.ok) throw new Error(tx('示例数据加载失败', 'Could not load the example'))
    file = new File([await response.blob()], name)
  }
  const ext = file.name.split('.').pop()?.toLowerCase()
  const type = Object.values(ImportTypes).find((name) => name === ext)
  if (!type) throw new Error(tx('请选择下方列出的文件格式', 'Choose a file format listed below'))
  const large = file.size > 1024 * 1024
  // Keep the parser in the browser Worker bundle while allowing direct use in Node.
  const job: SheetJob = { file, type }
  const sheet = import.meta.env.SSR
    ? await (await import('./index')).parseSheet(await file.arrayBuffer(), type)
    : await runWorker<Sheet>(worker, job, signal ?? new AbortController().signal)
  signal?.throwIfAborted()
  if (translateExample) {
    const { englishExample } = await import('./exampleText')
    signal?.throwIfAborted()
    return { ...sheet, rows: englishExample(sheet.rows), large }
  }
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
