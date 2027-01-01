import { tx } from '../../locale.ts'
import { Decoder } from './encoding.ts'
import { finishSheet } from './prepare.ts'
import { asBuffer, type SheetBytes } from './source.ts'
import type { ReadOptions, Sheet } from './types.ts'

function invalid(): never {
  throw new Error(tx('DTA 文件不完整或记录格式异常', 'Incomplete DTA file or invalid record'))
}

/**
 * Read a Stata dataset. Labeled numeric codes use their labels and numeric missing values become undefined by default.
 *
 * 读取 Stata 数据。带标签的数值码转为对应标签，数值缺失默认记为 undefined。
 *
 * @typeParam Raw - Whether to keep decoded values.
 *
 * 是否保留解码原值。
 * @param source - Stata DTA file bytes.
 *
 * Stata DTA 文件的字节数据。
 * @param options - By default, apply {@link prepareRows}. Set raw to true to skip conversion.
 *
 * 默认应用 {@link prepareRows}，将 raw 设为 true 可跳过转换。
 * @throws If the file is malformed or uses an unsupported feature. By default, empty tables and blank or duplicate names after trimming also cause an error.
 *
 * 文件损坏或使用了不支持的特性时抛出错误。默认模式下，表中无数据行或列，或列名去除两端空白后为空或重复时也会报错。
 */
export function readDta<Raw extends boolean = false>(
  source: SheetBytes,
  options?: ReadOptions<Raw>,
): Sheet<Raw> {
  const file = asBuffer(source)
  const bytes = new Uint8Array(file)
  const view = new DataView(file)
  const utf8 = new Decoder('utf-8', { fatal: true })
  const latin = new Decoder('windows-1252')
  let offset = 0
  function take(n: number) {
    if (!Number.isSafeInteger(n) || n < 0 || n > bytes.length - offset) invalid()
    const start = offset
    offset += n
    return start
  }
  function text(size: number) {
    const start = take(size)
    const chunk = bytes.subarray(start, offset)
    const end = chunk.indexOf(0)
    const field = end < 0 ? chunk : chunk.subarray(0, end)
    // Files predating Stata 14 have no declared encoding. Some writers emit UTF-8 anyway.
    try {
      return utf8.decode(field)
    } catch {
      return latin.decode(field)
    }
  }
  function expect(marker: string) {
    if (text(marker.length) !== marker) invalid()
  }

  const tagged = bytes[0] === '<'.charCodeAt(0)
  if (tagged) expect('<stata_dta><header><release>')
  const version = tagged ? Number(text(3)) : bytes[take(1)]
  if (!(tagged ? [117, 118, 119] : [104, 105, 108, 110, 111, 113, 114, 115]).includes(version))
    throw new Error(tx('无法识别 DTA 文件版本', 'Unrecognized DTA file version'))
  if (tagged) expect('</release><byteorder>')
  const order = tagged ? text(3) : bytes[take(1)]
  const little = order === 'LSF' || order === 2
  if (!little && order !== 'MSF' && order !== 1) invalid()
  function uint(width: number) {
    const start = take(width)
    let n = 0
    for (let i = 0; i < width; i++) n = n * 256 + bytes[start + (little ? width - 1 - i : i)]
    if (!Number.isSafeInteger(n)) invalid()
    return n
  }

  if (tagged) expect('</byteorder><K>')
  else {
    if (uint(1) !== 1) invalid()
    take(1)
  }
  const count = uint(version === 119 ? 4 : 2)
  if (tagged) expect('</K><N>')
  const nrows = uint(version >= 118 ? 8 : 4)
  const nameSize = version >= 118 ? 129 : version >= 110 ? 33 : 9
  const labelSize = version >= 108 ? 81 : 32
  if (count === 0 || count > file.byteLength / nameSize) invalid()
  let dataOffset = 0
  if (tagged) {
    expect('</N><label>')
    take(uint(version === 117 ? 1 : 2))
    expect('</label><timestamp>')
    take(uint(1))
    expect('</timestamp></header><map>')
    // The tenth map entry skips variable-length dataset characteristics.
    take(9 * 8)
    dataOffset = uint(8)
    take(4 * 8)
    expect('</map><variable_types>')
  } else take(labelSize + (version === 104 ? 0 : 18))

  // Normalize the three type encodings to fixed string widths or typed numeric readers.
  const longText = new Map<string, string>([['0:0', '']])
  const variableBytes = version === 117 ? 4 : version === 118 ? 2 : 3
  // Releases since Stata 8 reserve an extra 26 integer codes for .a through .z.
  const extraMissing = version >= 113 ? 26 : 0
  const numericTypes = [
    { size: 1, missing: 127 - extraMissing, read: (p: number) => view.getInt8(p) },
    { size: 2, missing: 32767 - extraMissing, read: (p: number) => view.getInt16(p, little) },
    { size: 4, missing: 2147483647 - extraMissing, read: (p: number) => view.getInt32(p, little) },
    { size: 4, missing: 2 ** 127, read: (p: number) => view.getFloat32(p, little) },
    { size: 8, missing: 2 ** 1023, read: (p: number) => view.getFloat64(p, little) },
  ]
  let rowSize = 0
  function fieldReader() {
    const code = uint(tagged ? 2 : 1)
    const numeric = tagged
      ? 65530 - code
      : version >= 111
        ? code - 251
        : 'bilfd'.indexOf(String.fromCharCode(code))
    if (numeric >= 0 && numeric < numericTypes.length) {
      const { size, missing, read } = numericTypes[numeric]
      rowSize += size
      return () => {
        const value = read(take(size))
        return value < missing && Number.isFinite(value) ? value : null
      }
    }
    if (code === 32768) {
      rowSize += 8
      return () => longText.get(uint(variableBytes) + ':' + uint(8 - variableBytes)) ?? invalid()
    }
    const size = version < 111 ? code - 127 : code
    if (size <= 0 || size > (tagged ? 2045 : 244)) invalid()
    rowSize += size
    return () => text(size)
  }
  const readers = Array.from({ length: count }, fieldReader)
  if (tagged) expect('</variable_types><varnames>')
  const names = readers.map(() => text(nameSize))
  if (names.includes('') || new Set(names).size !== count) invalid()
  if (tagged) expect('</varnames><sortlist>')
  take((count + 1) * (version === 119 ? 4 : 2))
  if (tagged) expect('</sortlist><formats>')
  take(count * (version >= 118 ? 57 : version >= 114 ? 49 : 12))
  if (tagged) expect('</formats><value_label_names>')
  const labelNames = readers.map(() => text(nameSize))
  if (tagged) {
    expect('</value_label_names>')
    take(dataOffset - offset)
    expect('<data>')
  } else {
    take(count * labelSize)
    if (version > 104) {
      const size = version < 110 ? 2 : 4
      while (uint(1)) take(uint(size))
      if (uint(size)) invalid()
    }
  }

  // Read shared text and value labels first so rows only need to be materialized once.
  const data = take(nrows * rowSize)
  if (tagged) {
    expect('</data><strls>')
    while (bytes[offset] === 'G'.charCodeAt(0)) {
      expect('GSO')
      const key = uint(4) + ':' + uint(version === 117 ? 4 : 8)
      if (uint(1) !== 130)
        throw new Error(tx('不支持 DTA 二进制长字符串', 'Binary DTA long strings are unsupported'))
      longText.set(key, text(uint(4)))
    }
    expect('</strls><value_labels>')
  }
  const tables = new Map<string, Map<number, string>>()
  while (tagged ? bytes[offset + 1] === 'l'.charCodeAt(0) : offset < bytes.length) {
    if (tagged) expect('<lbl>')
    const length = uint(4)
    const name = text(nameSize)
    take(3)
    const n = uint(4)
    const size = uint(4)
    if (length !== 8 + 8 * n + size) invalid()
    const offsets = take(n * 4)
    const values = take(n * 4)
    const start = offset
    const pool = bytes.subarray(start, start + size)
    if (pool.length !== size) invalid()
    const strings = new Map<number, string>()
    while (offset < start + size) {
      const at = offset - start
      const end = pool.indexOf(0, at)
      if (end < 0) invalid()
      strings.set(at, text(end - at + 1))
    }
    const labels = new Map<number, string>()
    for (let i = 0; i < n; i++) {
      const index = view.getUint32(offsets + i * 4, little)
      labels.set(view.getInt32(values + i * 4, little), strings.get(index) ?? invalid())
    }
    tables.set(name, labels)
    if (tagged) expect('</lbl>')
  }
  if (tagged) expect('</value_labels></stata_dta>')
  if (offset !== bytes.length) invalid()
  const labels = labelNames.map((name) => tables.get(name))
  offset = data
  const rows = Array.from({ length: nrows }, () =>
    Object.fromEntries(
      readers.map((read, i) => {
        const value = read()
        return [names[i], typeof value === 'number' ? (labels[i]?.get(value) ?? value) : value]
      }),
    ),
  )
  return finishSheet(rows, options)
}
