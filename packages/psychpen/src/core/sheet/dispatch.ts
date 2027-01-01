import { tx } from '../../locale.ts'
import { readCsv, writeCsv } from './csv.ts'
import { readJson, writeJson } from './json.ts'
import type { SheetBytes, SheetFile } from './source.ts'
import type { ReadOptions, ImportFormat, ExportFormat, Sheet } from './types.ts'

function unsupported(format: string): never {
  throw new RangeError(tx('不支持的文件格式：{0}', 'Unsupported file format: {0}', format))
}

/**
 * Read a table in a format chosen at runtime. For a known format, import the corresponding reader directly to keep unrelated readers out of the bundle.
 *
 * 按运行时指定的格式读取数据表。已知格式时可直接导入对应读取函数，避免打包其他格式的代码。
 *
 * @typeParam Raw - Whether to keep decoded values.
 *
 * 是否保留解码原值。
 * @param source - File bytes, a File or a Blob. CSV and TXT are read in chunks.
 *
 * 文件字节数据、File 或 Blob。CSV 和 TXT 分块读取。
 * @param format - Lowercase extension without a dot, such as 'sav' or 'xlsx'.
 *
 * 不含点号的小写扩展名，例如 'sav' 或 'xlsx'。
 * @param options - By default, apply {@link prepareRows}. Set raw to true to skip conversion.
 *
 * 默认应用 {@link prepareRows}，将 raw 设为 true 可跳过转换。
 * @returns Decoded rows and, for SAV, the variable dictionary.
 *
 * 解码后的数据行，SAV 文件还包含变量字典。
 * @throws If the format is unsupported or the selected reader cannot decode the file. By default, empty tables and blank or duplicate names after trimming also cause an error.
 *
 * 格式不受支持或对应读取器无法解析文件时抛出错误。默认模式下，表中无数据行或列，或列名去除两端空白后为空或重复时也会报错。
 */
export async function readSheet<Raw extends boolean = false>(
  source: SheetBytes | SheetFile,
  format: ImportFormat,
  options?: ReadOptions<Raw>,
): Promise<Sheet<Raw>> {
  if (format === 'csv' || format === 'txt') return readCsv(source, options)
  const bytes = 'size' in source ? await source.arrayBuffer() : source
  switch (format) {
    case 'xls':
      return (await import('./xls.ts')).readXls(bytes, options)
    case 'xlsx':
      return (await import('./xlsx.ts')).readXlsx(bytes, options)
    case 'dta':
      return (await import('./dta.ts')).readDta(bytes, options)
    case 'sav':
      return (await import('./sav.ts')).readSav(bytes, options)
    case 'parquet':
      return (await import('./parquet.ts')).readParquet(bytes, options)
    case 'json':
      return readJson(bytes, options)
    default:
      return unsupported(format)
  }
}

/**
 * Encode rows for saving or downloading, without writing to the file system.
 *
 * 将数据行编码为可保存或下载的字节数据，不写入文件系统。
 *
 * @param rows - Records in output order.
 *
 * 按输出顺序排列的记录。
 * @param format - Lowercase output extension without a dot.
 *
 * 不含点号的小写输出扩展名。
 * @param sheetName - Worksheet title for XLSX only. Defaults to PsychPen.
 *
 * 仅用于 XLSX 的工作表名，默认为 PsychPen。
 * @throws If the format is unsupported or the data cannot be encoded.
 *
 * 格式不受支持或数据无法编码时抛出错误。
 */
export async function writeSheet(
  rows: readonly Record<string, unknown>[],
  format: ExportFormat,
  sheetName?: string,
): Promise<Uint8Array<ArrayBuffer>> {
  switch (format) {
    case 'json':
      return writeJson(rows)
    case 'csv':
      return writeCsv(rows)
    case 'xlsx':
      return (await import('./writeXlsx.ts')).writeXlsx(rows, sheetName)
    default:
      return unsupported(format)
  }
}
