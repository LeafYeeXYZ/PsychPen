import { tx } from '../locale'
import type { Field } from '../study/fields'
import { parseText, writeCsv } from './csv'
import { ImportTypes, ExportTypes } from './formats'
export { ImportTypes, ExportTypes } from './formats'

type Row = Record<string, unknown>

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export type Sheet = { rows: Row[]; fields?: Field[] }
export async function parseSheet(source: Blob | ArrayBuffer, type: ImportTypes): Promise<Sheet> {
  if (type === ImportTypes.CSV || type === ImportTypes.TXT) return { rows: await parseText(source) }
  const file = source instanceof Blob ? await source.arrayBuffer() : source
  switch (type) {
    case ImportTypes.XLS:
      return { rows: (await import('./xls')).parseXls(file) }
    case ImportTypes.XLSX: {
      const { parseXlsx } = await import('./xlsx')
      return { rows: await parseXlsx(file) }
    }
    case ImportTypes.DTA:
      return { rows: (await import('./dta')).parseDta(file) }
    case ImportTypes.SAV:
      return (await import('./sav')).parseSav(file)
    case ImportTypes.PARQUET:
      return { rows: (await import('./parquet')).parseParquet(file) }
    case ImportTypes.JSON: {
      const rows: unknown = JSON.parse(new TextDecoder().decode(file))
      if (!Array.isArray(rows) || !rows.every(isRow))
        throw new Error(
          tx('JSON 应当是由数据行对象组成的数组', 'JSON must be an array of row objects'),
        )
      return { rows }
    }
  }
}

export async function exportSheet(
  sheet: Row[],
  type: ExportTypes,
  filename = 'PsychPen',
): Promise<Uint8Array<ArrayBuffer>> {
  switch (type) {
    case ExportTypes.JSON:
      return new TextEncoder().encode(JSON.stringify(sheet, null, 2))
    case ExportTypes.CSV:
      return writeCsv(sheet)
    case ExportTypes.XLSX:
      return (await import('./writeXlsx')).writeXlsx(sheet, filename)
  }
}
