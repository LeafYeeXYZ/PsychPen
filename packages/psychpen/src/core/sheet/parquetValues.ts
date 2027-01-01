import { tx } from '../../locale.ts'
import { invalid, MAX_BYTES, MAX_VALUES, tooLarge } from './parquetMetadata.ts'

type Column = { type: number; typeLength?: number }

function stream(data: Uint8Array) {
  let offset = 0
  const view = new DataView(data.buffer, data.byteOffset, data.length)
  function take(size: number) {
    if (!Number.isSafeInteger(size) || size < 0 || size > data.length - offset) invalid()
    const start = offset
    offset += size
    return data.subarray(start, offset)
  }
  function prefixed() {
    if (offset + 4 > data.length) invalid()
    const size = view.getInt32(offset, true)
    offset += 4
    return take(size)
  }
  function varint(bits: number) {
    let value = 0n
    for (let shift = 0; shift < bits; shift += 7) {
      const byte = data[offset++]
      if (byte === undefined) invalid()
      value |= BigInt(byte & 127) << BigInt(shift)
      if (byte < 128) {
        if (value >> BigInt(bits)) invalid()
        return value
      }
    }
    return invalid()
  }
  function signed(bits: number) {
    const value = varint(bits)
    return (value >> 1n) ^ -(value & 1n)
  }
  return {
    take,
    prefixed,
    uint: () => Number(varint(32)),
    signed,
    done: () => offset === data.length,
  }
}

// Read up to 32 low-order bits, including fields that straddle five bytes.
function unpack(data: Uint8Array, bit: number, width: number) {
  let value = 0
  let byte = Math.floor(bit / 8)
  for (let shift = -(bit % 8); shift < width; shift += 8) {
    value |= shift < 0 ? data[byte++] >>> -shift : data[byte++] << shift
  }
  return width ? (value & (0xffffffff >>> (32 - width))) >>> 0 : 0
}

function checkSize(count: number, width = 0) {
  if (count > MAX_VALUES) tooLarge()
  if (!Number.isInteger(count) || count < 0) invalid()
  if (!Number.isInteger(width) || width < 0 || width > 32) invalid()
}

export function decodeBitPacked(data: Uint8Array, bitWidth: number, count: number): number[] {
  checkSize(count, bitWidth)
  if (data.length !== Math.ceil((count * bitWidth) / 8)) invalid()
  // Only the deprecated BIT_PACKED level encoding uses the most significant bit first.
  let bit = 0
  return Array.from({ length: count }, () => {
    let value = 0
    for (let i = 0; i < bitWidth; i++, bit++)
      value = value * 2 + ((data[bit >> 3] >> (7 - (bit % 8))) & 1)
    return value
  })
}

export function decodeHybrid(data: Uint8Array, bitWidth: number, count: number): number[] {
  checkSize(count, bitWidth)
  const input = stream(data)
  const values: number[] = []
  while (values.length < count) {
    const header = input.uint()
    const size = header >>> 1
    const remaining = count - values.length
    if (!size) invalid()
    if (header & 1) {
      if (size * 8 > remaining + 7) invalid()
      const bytes = input.take(size * bitWidth)
      const length = Math.min(size * 8, remaining)
      for (let i = 0; i < length; i++) values.push(unpack(bytes, i * bitWidth, bitWidth))
    } else {
      if (size > remaining) invalid()
      const bytes = input.take(Math.ceil(bitWidth / 8))
      const value = unpack(bytes, 0, bytes.length * 8)
      if (value >= 2 ** bitWidth) invalid()
      for (let i = 0; i < size; i++) values.push(value)
    }
  }
  if (!input.done()) invalid()
  return values
}

function delta(input: ReturnType<typeof stream>, count: number, bits = 32) {
  const block = input.uint()
  const groups = input.uint()
  const size = block / groups
  if (!block || block % 128 || !groups || size % 32 || input.uint() !== count) invalid()
  let value = input.signed(bits)
  const values: (number | bigint)[] = [bits === 32 ? Number(value) : value]
  while (values.length < count) {
    const minimum = input.signed(bits)
    const widths = input.take(groups)
    for (const width of widths) {
      // Unused miniblocks have a width byte but no payload. The last used one is padded.
      if (values.length === count) break
      if (width > bits) invalid()
      const bytes = input.take((size * width) / 8)
      const length = Math.min(size, count - values.length)
      for (let i = 0; i < length; i++) {
        const bit = i * width
        let diff = BigInt(unpack(bytes, bit, Math.min(width, 32)))
        if (width > 32) diff |= BigInt(unpack(bytes, bit + 32, width - 32)) << 32n
        value = BigInt.asIntN(bits, value + minimum + diff)
        values.push(bits === 32 ? Number(value) : value)
      }
    }
  }
  return values
}

function deltaBytes(
  input: ReturnType<typeof stream>,
  count: number,
  encoding: number,
  column: Column,
) {
  const prefixes = encoding === 7 ? delta(input, count) : undefined
  const lengths = delta(input, count)
  const values: Uint8Array[] = []
  let total = 0
  for (let i = 0; i < count; i++) {
    const prefix = Number(prefixes?.[i] ?? 0)
    const previous = values[i - 1]
    if (prefix < 0 || prefix > (previous?.length ?? 0)) invalid()
    const suffix = input.take(Number(lengths[i]))
    const size = prefix + suffix.length
    if (column.type === 7 && size !== column.typeLength) invalid()
    // Prefix reuse can expand a small page quadratically.
    total += size
    if (total > MAX_BYTES) tooLarge()
    if (!prefix) values.push(suffix)
    else {
      const bytes = new Uint8Array(size)
      bytes.set(previous.subarray(0, prefix))
      bytes.set(suffix, prefix)
      values.push(bytes)
    }
  }
  return values
}

function plain(data: Uint8Array, count: number, column: Column, split: boolean) {
  const { type, typeLength } = column
  if (split && ![1, 2, 4, 5, 7].includes(type)) invalid()
  if (type === 0) {
    if (data.length !== Math.ceil(count / 8)) invalid()
    return Array.from({ length: count }, (_, i) => Boolean(data[i >> 3] & (1 << (i % 8))))
  }
  if (type === 6) {
    if (count * 4 > data.length) invalid()
    const input = stream(data)
    const values = []
    for (let i = 0; i < count; i++) values.push(input.prefixed())
    if (!input.done()) invalid()
    return values
  }
  const width = type === 7 ? typeLength : [0, 4, 8, 12, 4, 8][type]
  if (!width || data.length !== width * count) invalid()
  if (split) {
    const bytes = new Uint8Array(data.length)
    for (let i = 0; i < count; i++)
      for (let j = 0; j < width; j++) bytes[i * width + j] = data[j * count + i]
    data = bytes
  }
  const view = new DataView(data.buffer, data.byteOffset, data.length)
  const values = []
  for (let p = 0; p < data.length; p += width) {
    if (type === 1) values.push(view.getInt32(p, true))
    else if (type === 2) values.push(view.getBigInt64(p, true))
    else if (type === 4) values.push(view.getFloat32(p, true))
    else if (type === 5) values.push(view.getFloat64(p, true))
    else values.push(data.subarray(p, p + width))
  }
  return values
}

export function decodeValues(
  data: Uint8Array,
  count: number,
  encoding: number,
  column: Column,
  dictionary?: unknown[],
): unknown[] {
  checkSize(count)
  if (!count) return []
  if (encoding === 0 || encoding === 9) return plain(data, count, column, encoding === 9)
  if (encoding === 2 || encoding === 8) {
    if (!dictionary) invalid()
    return decodeHybrid(data.subarray(1), data[0], count).map((i) =>
      i < dictionary.length ? dictionary[i] : invalid(),
    )
  }
  const input = stream(data)
  let values: unknown[]
  if (encoding === 3 && column.type === 0)
    values = decodeHybrid(input.prefixed(), 1, count).map(Boolean)
  else if (encoding === 5 && (column.type === 1 || column.type === 2))
    values = delta(input, count, column.type === 1 ? 32 : 64)
  else if (
    (encoding === 6 && column.type === 6) ||
    (encoding === 7 && [6, 7].includes(column.type))
  )
    values = deltaBytes(input, count, encoding, column)
  else throw new Error(tx('不支持 Parquet 编码 {0}', 'Unsupported Parquet encoding {0}', encoding))
  if (!input.done()) invalid()
  return values
}
