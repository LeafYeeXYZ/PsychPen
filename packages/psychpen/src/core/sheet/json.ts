import { tx } from '../../locale.ts'
import { Decoder, Encoder } from './encoding.ts'
import { finishSheet } from './prepare.ts'
import { jsonValue } from './rows.ts'
import type { SheetBytes } from './source.ts'
import type { ReadOptions, Sheet } from './types.ts'

function isRow(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// ES2023 revivers only see rounded numbers. Skip quoted strings and protect integer
// literals outside the safe range before parsing, including those in nested data.
function preserveIntegers(text: string) {
  if (!/\d{16}/.test(text)) return text
  const tokens = /"[^"\\]*(?:\\.[^"\\]*)*"|(?<=[[:,\s])-?[1-9]\d{15,}(?=\s*[,\]}])/g
  return text.replace(tokens, (token) =>
    token.startsWith('"') || Number.isSafeInteger(Number(token)) ? token : '"' + token + '"',
  )
}

/**
 * Read a JSON array of records. Integer literals outside the safe range are kept as strings in both modes. Nested values become JSON text unless raw mode is selected.
 *
 * 读取由行对象组成的 JSON 数组。两种模式均将超出安全范围的整数原文保留为字符串。默认将嵌套值转为 JSON 文本，原始模式下保留嵌套值。
 *
 * @typeParam Raw - Whether to keep decoded values.
 *
 * 是否保留解码原值。
 * @param source - UTF-8 encoded JSON bytes.
 *
 * UTF-8 编码的 JSON 字节数据。
 * @param options - By default, apply {@link prepareRows}. Set raw to true to skip conversion.
 *
 * 默认应用 {@link prepareRows}，将 raw 设为 true 可跳过转换。
 * @throws If the JSON is invalid or does not contain an array of row objects. By default, empty tables and blank or duplicate names after trimming also cause an error.
 *
 * JSON 语法无效或顶层不是行对象数组时抛出错误。默认模式下，表中无数据行或列，或列名去除两端空白后为空或重复时也会报错。
 */
export function readJson<Raw extends boolean = false>(
  source: SheetBytes,
  options?: ReadOptions<Raw>,
): Sheet<Raw> {
  const rows: unknown = JSON.parse(preserveIntegers(new Decoder().decode(source)))
  if (!Array.isArray(rows) || !rows.every(isRow))
    throw new Error(tx('JSON 应当是由数据行对象组成的数组', 'JSON must be an array of row objects'))
  return finishSheet(rows, options)
}

/**
 * Encode rows as UTF-8 JSON with two-space indentation. Bigints become decimal strings.
 *
 * 将数据行编码为缩进两格的 UTF-8 JSON，bigint 转为十进制字符串。
 *
 * @param rows - Records in output order, without circular references.
 *
 * 按输出顺序排列的记录，不可包含循环引用。
 */
export function writeJson(rows: readonly Record<string, unknown>[]) {
  // Avoid calling a replacer for every cell unless native serialization fails on a bigint.
  let text: string
  try {
    text = JSON.stringify(rows, null, 2)
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    text = JSON.stringify(rows, jsonValue, 2)
  }
  return new Encoder().encode(text)
}
