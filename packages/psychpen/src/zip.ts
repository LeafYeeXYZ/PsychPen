/**
 * Read individual ZIP entries or create archives from text and binary data.
 *
 * 读取指定的 ZIP 条目，或将文本与二进制数据打包为 ZIP 文件。
 *
 * @module zip
 */

import { Decoder, Encoder } from './core/sheet/encoding.ts'
import { asBuffer } from './core/sheet/source.ts'
import { tx } from './locale.ts'

// Only the stream operations used below are required, even without DOM declarations.
interface ByteStream {
  pipeThrough(transform: object, options?: { signal?: ZipSignal }): ByteStream
  getReader(): {
    read(): Promise<{ done: false; value: Uint8Array } | { done: true; value?: undefined }>
    cancel(): Promise<void>
  }
}
declare const Blob: new (parts: Uint8Array<ArrayBuffer>[]) => { stream(): ByteStream }
declare const CompressionStream: new (format: 'deflate-raw') => object
declare const DecompressionStream: new (format: 'deflate-raw') => object
declare const Response: new (body: ByteStream) => { arrayBuffer(): Promise<ArrayBuffer> }

let crcTable: Uint32Array | undefined

function crc32(bytes: Uint8Array) {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, i) => {
    for (let bit = 0; bit < 8; bit++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0)
    return i
  })
  let crc = -1
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255]
  return (crc ^ -1) >>> 0
}

function invalid(): never {
  throw new Error(tx('ZIP 文件无效或格式不受支持', 'Invalid or unsupported ZIP archive'))
}

/**
 * An entry exceeds the read limit or the output exceeds classic ZIP limits.
 *
 * 条目超过读取上限，或输出超出传统 ZIP 格式的限制。
 */
export class ZipSizeError extends Error {
  /**
   * Report a ZIP size limit violation.
   *
   * 报告超出 ZIP 大小限制的错误。
   */
  constructor() {
    super(tx('超出 ZIP 大小限制', 'ZIP size limit exceeded'))
    this.name = 'ZipSizeError'
  }
}

/**
 * The part of a native AbortSignal used when reading ZIP entries.
 *
 * 读取 ZIP 条目时用到的原生 AbortSignal 接口。
 */
export interface ZipSignal {
  /**
   * Throw the cancellation reason if the operation has been aborted.
   *
   * 操作已取消时，抛出取消原因。
   */
  throwIfAborted(): void
}

async function inflate(bytes: Uint8Array<ArrayBuffer>, size: number, signal?: ZipSignal) {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'), { signal })
    .getReader()
  // The directory size is untrusted. Stop as soon as the stream exceeds it.
  const result = new Uint8Array(size)
  let pos = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    if (pos + value.length > size) {
      await reader.cancel()
      invalid()
    }
    result.set(value, pos)
    pos += value.length
  }
  if (pos !== size) invalid()
  return result
}

/**
 * Access the entries of an indexed ZIP archive by their exact paths.
 *
 * 按完整路径访问已建立索引的 ZIP 条目。
 */
export interface ZipArchive {
  /**
   * Check for a path without reading its contents.
   *
   * 检查路径是否存在，不读取条目内容。
   * @param name - Case-sensitive path within the archive.
   *
   * 压缩包内区分大小写的路径。
   */
  has(name: string): boolean
  /**
   * Read a stored or DEFLATE-compressed entry and verify its size and CRC32.
   *
   * 读取未压缩或使用 DEFLATE 压缩的条目，校验大小和 CRC32。
   * @param name - Case-sensitive path within the archive.
   *
   * 压缩包内区分大小写的路径。
   * @param limit - Nonnegative integer byte limit before and after compression. Defaults to 256 MiB.
   *
   * 压缩前后均须满足的字节数上限，须为非负整数，默认为 256 MiB。
   * @param signal - Optional native AbortSignal for cancelling the read.
   *
   * 可传入原生 AbortSignal 取消读取。
   * @returns Uncompressed bytes. Stored entries can share memory with the input.
   *
   * 解压后的字节。未压缩条目可能与输入共享内存。
   * @throws ZipSizeError when the size limit is exceeded. Missing, encrypted, damaged or unsupported entries and cancelled reads also reject.
   *
   * 超过大小限制时抛出 ZipSizeError。条目不存在、已加密、已损坏、格式不受支持或取消读取时也会失败。
   */
  read(name: string, limit?: number, signal?: ZipSignal): Promise<Uint8Array<ArrayBuffer>>
}

/**
 * Index a single-volume ZIP or ZIP64 archive without decompressing its contents.
 *
 * 为单卷 ZIP 或 ZIP64 文件建立索引，不解压条目内容。
 * @param file - Complete archive bytes. Keep them unchanged while using the archive.
 *
 * 完整的压缩包字节。访问条目期间请勿修改输入。
 * @returns An index of entry paths decoded as UTF-8.
 *
 * 以 UTF-8 解码条目路径得到的索引。
 * @throws An error for an invalid directory, duplicate paths or a multi-volume archive.
 *
 * 目录无效、路径重复或输入为分卷压缩包时抛出错误。
 */
export function openZip(file: ArrayBuffer | Uint8Array): ZipArchive {
  const bytes = new Uint8Array(asBuffer(file))
  const view = new DataView(bytes.buffer)
  const u16 = (p: number) => view.getUint16(p, true)
  const u32 = (p: number) => view.getUint32(p, true)
  function u64(p: number) {
    const n = Number(view.getBigUint64(p, true))
    return Number.isSafeInteger(n) ? n : invalid()
  }
  let end = bytes.length - 22
  const min = Math.max(0, end - 65535)
  while (end >= min && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--
  if (end < min || u32(end + 4) || u16(end + 8) !== u16(end + 10)) invalid()
  let count = u16(end + 10)
  let length = u32(end + 12)
  let start = u32(end + 16)
  if (end >= 20 && u32(end - 20) === 0x07064b50) {
    const record = u64(end - 12)
    if (
      u32(end - 16) ||
      u32(end - 4) !== 1 ||
      record + 56 > end - 20 ||
      u32(record) !== 0x06064b50 ||
      u64(record + 16) ||
      u64(record + 24) !== u64(record + 32)
    )
      invalid()
    count = u64(record + 32)
    length = u64(record + 40)
    start = u64(record + 48)
    end = record
  }
  if (start + length > end || count > length / 46) invalid()
  const names = new Map<string, number>()
  const decoder = new Decoder()
  let pos = start
  for (let i = 0; i < count; i++) {
    if (pos + 46 > start + length || u32(pos) !== 0x02014b50 || u16(pos + 34)) invalid()
    const nameEnd = pos + 46 + u16(pos + 28)
    const next = nameEnd + u16(pos + 30) + u16(pos + 32)
    if (next > start + length) invalid()
    const name = decoder.decode(bytes.subarray(pos + 46, nameEnd))
    if (names.has(name)) invalid()
    names.set(name, pos)
    pos = next
  }
  if (pos !== start + length) invalid()

  async function read(name: string, limit = 256 * 1024 * 1024, signal?: ZipSignal) {
    signal?.throwIfAborted()
    if (!Number.isSafeInteger(limit) || limit < 0) throw new ZipSizeError()
    const entry = names.get(name) ?? invalid()
    const flags = u16(entry + 8)
    const method = u16(entry + 10)
    const checksum = u32(entry + 16)
    let packed = u32(entry + 20)
    let size = u32(entry + 24)
    let offset = u32(entry + 42)
    const nameSize = u16(entry + 28)
    // ZIP64 includes only the fields that overflowed the classic header.
    if (size === 0xffffffff || packed === 0xffffffff || offset === 0xffffffff) {
      let p = entry + 46 + nameSize
      const stop = p + u16(entry + 30)
      while (p + 4 <= stop && u16(p) !== 1) p += 4 + u16(p + 2)
      if (p + 4 > stop) invalid()
      const last = p + 4 + u16(p + 2)
      p += 4
      function extended() {
        if (last > stop || p + 8 > last) invalid()
        p += 8
        return u64(p - 8)
      }
      if (size === 0xffffffff) size = extended()
      if (packed === 0xffffffff) packed = extended()
      if (offset === 0xffffffff) offset = extended()
    }
    if (Math.max(size, packed) > limit) throw new ZipSizeError()
    if (
      flags & 1 ||
      (method !== 0 && method !== 8) ||
      offset + 30 > start ||
      u32(offset) !== 0x04034b50 ||
      u16(offset + 6) !== flags ||
      u16(offset + 8) !== method ||
      u16(offset + 26) !== nameSize
    )
      invalid()
    const from = offset + 30 + nameSize + u16(offset + 28)
    if (from + packed > start) invalid()
    for (let i = 0; i < nameSize; i++)
      if (bytes[offset + 30 + i] !== bytes[entry + 46 + i]) invalid()
    const body = bytes.subarray(from, from + packed)
    const result = method === 0 ? body : await inflate(body, size, signal)
    if (result.length !== size || crc32(result) !== checksum) invalid()
    return result
  }
  return { has: (name: string) => names.has(name), read }
}

/**
 * Create a ZIP archive, compressing UTF-8 text with DEFLATE only when it saves space.
 *
 * 创建 ZIP 文件。文本按 UTF-8 编码，仅在能减小体积时使用 DEFLATE 压缩。
 * @param files - Entry paths mapped to text or uncompressed byte arrays. Binary input is stored verbatim.
 *
 * 条目路径与文本或字节数组的映射。二进制数据原样存储。
 * @returns Complete ZIP file bytes.
 *
 * 完整的 ZIP 文件字节。
 * @throws ZipSizeError for empty or oversized names or archives that require ZIP64.
 *
 * 名称为空、名称过长或输出需要 ZIP64 时抛出 ZipSizeError。
 */
export async function createZip(
  files: Record<string, string | Uint8Array>,
): Promise<Uint8Array<ArrayBuffer>> {
  const encoder = new Encoder()
  const parts: Uint8Array[] = []
  const directory: Uint8Array[] = []
  let offset = 0
  let length = 0
  for (const [path, value] of Object.entries(files)) {
    const name = encoder.encode(path)
    let data: Uint8Array
    let body: Uint8Array
    if (typeof value === 'string') {
      const text = encoder.encode(value)
      const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))
      const compressed = new Uint8Array(await new Response(stream).arrayBuffer())
      data = text
      body = compressed.length < data.length ? compressed : data
    } else {
      data = value
      body = value
    }
    if (!name.length || name.length > 65535 || data.length >= 0xffffffff) throw new ZipSizeError()
    const local = new Uint8Array(30 + name.length)
    const header = new DataView(local.buffer)
    header.setUint32(0, 0x04034b50, true)
    header.setUint16(4, 20, true)
    header.setUint16(6, 0x800, true) // UTF-8 names
    header.setUint16(8, body === data ? 0 : 8, true)
    header.setUint16(12, 33, true) // 1980-01-01, the earliest DOS date
    header.setUint32(14, crc32(data), true)
    header.setUint32(18, body.length, true)
    header.setUint32(22, data.length, true)
    header.setUint16(26, name.length, true)
    local.set(name, 30)
    const central = new Uint8Array(46 + name.length)
    const record = new DataView(central.buffer)
    record.setUint32(0, 0x02014b50, true)
    record.setUint16(4, 20, true)
    central.set(local.subarray(4, 30), 6)
    record.setUint32(42, offset, true)
    central.set(name, 46)
    parts.push(local, body)
    directory.push(central)
    offset += local.length + body.length
    length += central.length
    if (offset + length + 22 >= 0xffffffff || directory.length >= 65535) throw new ZipSizeError()
  }
  const result = new Uint8Array(offset + length + 22)
  let pos = 0
  for (const part of [...parts, ...directory]) {
    result.set(part, pos)
    pos += part.length
  }
  const footer = new DataView(result.buffer, pos)
  footer.setUint32(0, 0x06054b50, true)
  footer.setUint16(8, directory.length, true)
  footer.setUint16(10, directory.length, true)
  footer.setUint32(12, length, true)
  footer.setUint32(16, offset, true)
  return result
}
