import { runWorker } from '../calculates/task'
import { downloadFile } from '../download'
import { tx, getLanguage } from '../locale'
import { isPublicExample, type Example } from './examples'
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

export async function loadRows(file?: File, signal?: AbortSignal, example: Example = 'demo') {
  signal?.throwIfAborted()
  const dataset = !file && isPublicExample(example)
  const translateExample = !file && !dataset && getLanguage() === 'en'
  if (!file) {
    const name = example + '.csv'
    const path = '/datasets/' + (example === 'BIG5' ? 'BIG5.zip' : name)
    const response = await fetch(path, { signal })
    if (!response.ok) throw new Error(tx('示例数据加载失败', 'Could not load the example'))
    if (example === 'BIG5') {
      const [{ unzipSync }, buffer] = await Promise.all([import('fflate'), response.arrayBuffer()])
      signal?.throwIfAborted()
      const csv = unzipSync(new Uint8Array(buffer))['BIG5/data.csv']
      file = new File([csv], name)
    } else file = new File([await response.blob()], name)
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
  // Rdatasets adds a row index that is not a study variable.
  if (dataset && sheet.rows[0] && Object.hasOwn(sheet.rows[0], 'rownames')) {
    for (const row of sheet.rows) delete row.rownames
  }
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
