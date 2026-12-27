import type { WorkBook, utils as SheetUtils } from '@e965/xlsx'

import { savFields, type Field } from '../study/fields'
import { ImportTypes, ExportTypes } from './formats'
export { ImportTypes, ExportTypes } from './formats'

type Row = Record<string, unknown>

function firstSheet(book: WorkBook, utils: typeof SheetUtils): Row[] {
  const sheet = book.Sheets[book.SheetNames[0]]
  if (!sheet) throw new Error('未找到可读取的工作表')
  return utils.sheet_to_json<Row>(sheet)
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export type Sheet = { rows: Row[]; fields?: Field[] }
export async function parseSheet(file: ArrayBuffer, type: ImportTypes): Promise<Sheet> {
  if (type === ImportTypes.SAV) {
    const { SavParser, Feeder } = await import('./sav/main')
    const parsed = await new SavParser().all(new Feeder(file))
    const fields = savFields(parsed)
    if (new Set(fields.map((f) => f.name)).size !== fields.length) throw new Error('SAV 变量名重复')
    return {
      fields,
      rows: parsed.rows.map((row) =>
        Object.fromEntries(
          Array.from(row, ([key, value]) => [parsed.internal.names.get(key) || key, value]),
        ),
      ),
    }
  }
  return { rows: await rowsOnly(file, type) }
}
export async function importSheet(file: ArrayBuffer, type: ImportTypes): Promise<Row[]> {
  return (await parseSheet(file, type)).rows
}
async function rowsOnly(file: ArrayBuffer, type: Exclude<ImportTypes, 'sav'>): Promise<Row[]> {
  switch (type) {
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
  }
  const { read, utils } = await import('@e965/xlsx')
  if (type === ImportTypes.DTA) {
    const dta = await import('./dta.min.js')
    dta.set_utils(utils)
    return firstSheet(dta.parse(new Uint8Array(file)), utils)
  }
  const book =
    type === ImportTypes.CSV || type === ImportTypes.TXT
      ? read(new TextDecoder().decode(file), { type: 'string', raw: true })
      : read(file)
  return firstSheet(book, utils)
}

export async function exportSheet(
  sheet: Row[],
  type: ExportTypes,
  filename = 'PsychPen',
): Promise<Uint8Array<ArrayBuffer>> {
  if (type === ExportTypes.JSON) return new TextEncoder().encode(JSON.stringify(sheet, null, 2))
  const { write, utils } = await import('@e965/xlsx')
  const numbers =
    type === ExportTypes.NUMBERS
      ? (await import('@e965/xlsx/dist/xlsx.zahl.mjs')).default
      : undefined
  const book = utils.book_new()
  const sheetName =
    filename
      .replace(/[\\/?*[\]:]/g, '_')
      .slice(0, 31)
      .trim() || 'PsychPen'
  utils.book_append_sheet(book, utils.json_to_sheet(sheet), sheetName)
  return new Uint8Array(write(book, { type: 'array', bookType: type, numbers }))
}
