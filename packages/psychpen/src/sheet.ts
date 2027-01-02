/**
 * Read Excel, delimited text, SPSS, Stata, Parquet and JSON tables. Write XLSX, CSV and JSON. Sample rows or assign them to groups.
 *
 * 读取 Excel、分隔文本、SPSS、Stata、Parquet 和 JSON 数据表，写入 XLSX、CSV 和 JSON。按行随机抽样或分组。
 *
 * @module sheet
 */

export { prepareRows } from './core/sheet/prepare.ts'
export { matchesMissingCode } from './core/missingCode.ts'
export { randomizeRows, type RandomPlan, type RandomAllocation } from './core/randomize.ts'
export { readSheet, writeSheet } from './core/sheet/dispatch.ts'
export { readCsv, writeCsv } from './core/sheet/csv.ts'
export { readJson, writeJson } from './core/sheet/json.ts'
export { readXls } from './core/sheet/xls.ts'
export { readXlsx } from './core/sheet/xlsx.ts'
export { writeXlsx } from './core/sheet/writeXlsx.ts'
export { readSav } from './core/sheet/sav.ts'
export { readDta } from './core/sheet/dta.ts'
export { readParquet } from './core/sheet/parquet.ts'
export type { SheetBytes, SheetFile } from './core/sheet/source.ts'
export {
  importFormats,
  exportFormats,
  type ImportFormat,
  type ExportFormat,
  type Sheet,
  type SheetRow,
  type ReadOptions,
  type SheetField,
} from './core/sheet/types.ts'
