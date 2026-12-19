export const ImportTypes = {
  XLS: 'xls',
  XLSX: 'xlsx',
  CSV: 'csv',
  TXT: 'txt',
  JSON: 'json',
  NUMBERS: 'numbers',
  DTA: 'dta',
  SAV: 'sav',
  PARQUET: 'parquet',
} as const
export type ImportTypes = (typeof ImportTypes)[keyof typeof ImportTypes]

export const ExportTypes = { XLSX: 'xlsx', CSV: 'csv', NUMBERS: 'numbers', JSON: 'json' } as const
export type ExportTypes = (typeof ExportTypes)[keyof typeof ExportTypes]
