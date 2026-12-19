import { read, utils, write, type WorkBook } from '@e965/xlsx'
import numbers from '@e965/xlsx/dist/xlsx.zahl.mjs'

import { ImportTypes, ExportTypes } from './formats'
export { ImportTypes, ExportTypes } from './formats'

type Row = Record<string, unknown>

function firstSheet(book: WorkBook): Row[] {
  const sheet = book.Sheets[book.SheetNames[0]]
  if (!sheet) throw new Error('未找到可读取的工作表')
  return utils.sheet_to_json<Row>(sheet)
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function importSheet(file: ArrayBuffer, type: ImportTypes): Promise<Row[]> {
  switch (type) {
    case ImportTypes.DTA: {
      const dta = await import('./dta.min.js')
      dta.set_utils(utils)
      return firstSheet(dta.parse(new Uint8Array(file)))
    }
    case ImportTypes.SAV: {
      const { SavParser, Feeder } = await import('./sav/main')
      const parsed = await new SavParser().all(new Feeder(file))
      return parsed.rows.map((row) =>
        Object.fromEntries(
          Array.from(row, ([key, value]) => [parsed.internal.names.get(key) || key, value]),
        ),
      )
    }
    case ImportTypes.PARQUET: {
      const { parquetReadObjects } = await import('hyparquet')
      return parquetReadObjects({ file })
    }
    case ImportTypes.JSON: {
      const rows: unknown = JSON.parse(new TextDecoder().decode(file))
      if (!Array.isArray(rows) || !rows.every(isRow))
        throw new Error('JSON 应当是由数据行对象组成的数组')
      return rows
    }
    case ImportTypes.CSV:
    case ImportTypes.TXT:
      return firstSheet(read(new TextDecoder().decode(file), { type: 'string', raw: true }))
    default:
      return firstSheet(read(file))
  }
}

export function exportSheet(
  sheet: Row[],
  type: ExportTypes,
  filename = 'PsychPen',
): Uint8Array<ArrayBuffer> {
  if (type === ExportTypes.JSON) return new TextEncoder().encode(JSON.stringify(sheet, null, 2))
  const book = utils.book_new()
  const sheetName =
    filename
      .replace(/[\\/?*[\]:]/g, '_')
      .slice(0, 31)
      .trim() || 'PsychPen'
  utils.book_append_sheet(book, utils.json_to_sheet(sheet), sheetName)
  return new Uint8Array(write(book, { type: 'array', bookType: type, numbers }))
}

export function downloadSheet(sheet: Row[], type: ExportTypes, filename = 'PsychPen') {
  const blob = new Blob([exportSheet(sheet, type, filename)], { type: 'application/octet-stream' })
  const a = document.createElement('a')
  const url = URL.createObjectURL(blob)
  a.href = url
  a.download = filename + '.' + type
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
