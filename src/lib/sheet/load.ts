import {
  importFormats,
  readSheet,
  type ImportFormat,
  type ExportFormat,
  type Sheet,
} from 'psychpen/sheet'

import { runWorker } from '../calculates/task'
import { downloadFile } from '../download'
import { tx, getLanguage } from '../locale'
import type { PublicDataset } from './datasets'

const scales = { nominal: '称名', ordinal: '等级', scale: '标度' }

export type SheetJob =
  | { file: File; type: ImportFormat }
  | { rows: Sheet<true>['rows']; type: ExportFormat; filename: string; header?: string[] }

function worker() {
  return new Worker(new URL('./sheet.worker.ts', import.meta.url), {
    type: 'module',
    name: 'psychpen-' + getLanguage(),
  })
}

async function datasetFile(dataset: PublicDataset, signal?: AbortSignal) {
  const name = dataset + '.csv'
  const path = '/datasets/' + (dataset === 'BIG5' ? 'BIG5.zip' : name)
  const response = await fetch(path, { signal })
  if (!response.ok) throw new Error(tx('公开数据集加载失败', 'Could not load the public dataset'))
  if (dataset === 'BIG5') {
    const [openZip, buffer] = await Promise.all([
      import('psychpen/zip').then((zip) => zip.openZip),
      response.arrayBuffer(),
    ])
    try {
      const csv = await openZip(buffer).read('BIG5/data.csv', 8 * 1024 * 1024, signal)
      return new File([csv], name)
    } catch {
      signal?.throwIfAborted()
      throw new Error(tx('公开数据集加载失败', 'Could not load the public dataset'))
    }
  }
  return new File([await response.blob()], name)
}

export async function loadRows(source: File | PublicDataset, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const file = typeof source === 'string' ? await datasetFile(source, signal) : source
  const ext = file.name.split('.').pop()?.toLowerCase()
  const type = importFormats.find((name) => name === ext)
  if (!type) throw new Error(tx('请选择下方列出的文件格式', 'Choose a file format listed below'))
  const large = file.size > 1024 * 1024
  // Keep the parser in the browser Worker bundle while allowing direct use in Node.
  const job: SheetJob = { file, type }
  const sheet = import.meta.env.SSR
    ? await readSheet(file, type)
    : await runWorker<Sheet>(worker, job, signal ?? new AbortController().signal)
  signal?.throwIfAborted()
  // Rdatasets adds a row index that is not a study variable.
  if (typeof source === 'string' && sheet.rows[0] && Object.hasOwn(sheet.rows[0], 'rownames')) {
    for (const row of sheet.rows) delete row.rownames
    sheet.cols = sheet.cols.filter(({ name }) => name !== 'rownames')
  }
  const fields = sheet.fields?.map((field) => ({
    ...field,
    scale: field.scale && scales[field.scale],
  }))
  return { rows: sheet.rows, cols: sheet.cols, fields, large }
}

export async function encodeSheet(
  rows: Sheet['rows'],
  type: ExportFormat,
  filename: string,
  signal: AbortSignal,
  columns?: Sheet['cols'],
) {
  const job: SheetJob = { rows, type, filename, header: columns?.map((col) => col.name) }
  return runWorker<Uint8Array<ArrayBuffer>>(worker, job, signal)
}
export async function downloadSheet(
  rows: Sheet['rows'],
  type: ExportFormat,
  filename: string,
  signal: AbortSignal,
  columns?: Sheet['cols'],
) {
  const bytes = await encodeSheet(rows, type, filename, signal, columns)
  signal.throwIfAborted()
  downloadFile(new Blob([bytes], { type: 'application/octet-stream' }), filename + '.' + type)
}
