import { tx } from '../../locale.ts'
import { Decoder } from './encoding.ts'

export const MAX_VALUES = 2 ** 24
export const MAX_BYTES = 256 * 1024 * 1024

export function invalid(): never {
  throw new Error(tx('Parquet 文件不完整或格式异常', 'Incomplete or invalid Parquet file'))
}

export function tooLarge(): never {
  throw new Error(tx('Parquet 数据量过大', 'Parquet data is too large'))
}

let utf8: Decoder | undefined

export function text(bytes: unknown) {
  if (!(bytes instanceof Uint8Array)) invalid()
  try {
    utf8 ??= new Decoder('utf-8', { fatal: true })
    return utf8.decode(bytes)
  } catch {
    invalid()
  }
}

export class Fields extends Map<number, unknown> {
  // The only integers used for addressing, levels and type codes are nonnegative.
  number(id: number, fallback?: number) {
    const n = this.has(id) ? this.get(id) : fallback
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) invalid()
    return n
  }

  struct(id: number): Fields {
    const child = this.get(id)
    return child instanceof Fields ? child : invalid()
  }

  list(id: number): unknown[] {
    const list = this.get(id)
    return Array.isArray(list) ? list : invalid()
  }

  structs(id: number): Fields[] {
    const items = this.list(id)
    return items.every((item) => item instanceof Fields) ? items : invalid()
  }
}

// Both footer and page headers use Thrift's compact protocol. Consume unknown
// fields according to their wire type, leaving opaque binary payloads as views.
export function readStruct(bytes: Uint8Array) {
  let pos = 0
  let remaining = 2 ** 20
  function byte() {
    return bytes[pos++] ?? invalid()
  }
  function take(n: number) {
    if (n > bytes.length - pos) invalid()
    pos += n
    return bytes.subarray(pos - n, pos)
  }
  function varint() {
    let n = 0
    for (let shift = 0; shift < 64; shift += 7) {
      const b = byte()
      if (shift === 63 && b > 1) invalid()
      n += (b & 127) * 2 ** shift
      if (b < 128) return n
    }
    invalid()
  }
  function integer() {
    const n = varint()
    if (!Number.isSafeInteger(n)) return NaN
    return n % 2 === 0 ? n / 2 : -(n + 1) / 2
  }
  function read(type: number, depth: number, field = false): unknown {
    if (depth > 64) invalid()
    if (--remaining < 0) tooLarge()
    switch (type) {
      case 1:
      case 2:
        return (field ? type : byte()) === 1
      case 3:
        return (byte() << 24) >> 24
      case 4:
      case 5:
      case 6:
        return integer()
      case 7:
        return take(8)
      case 8:
        return take(varint())
      case 9:
      case 10: {
        const head = byte()
        const n = head < 240 ? head >> 4 : varint()
        if (n > bytes.length - pos) invalid()
        const items = []
        for (let i = 0; i < n; i++) items.push(read(head & 15, depth + 1))
        return items
      }
      case 11: {
        const n = varint()
        const pair = n && byte()
        for (let i = 0; i < n; i++) {
          read(pair >> 4, depth + 1)
          read(pair & 15, depth + 1)
        }
        return null
      }
      case 12: {
        const fields = new Fields()
        let id = 0
        for (let head = byte(); head; head = byte()) {
          id = head < 16 ? integer() : id + (head >> 4)
          if (fields.has(id) || id < -32768 || id > 32767) invalid()
          fields.set(id, read(head & 15, depth + 1, true))
        }
        return fields
      }
      case 13:
        return take(16)
      default:
        invalid()
    }
  }
  const fields = read(12, 0)
  if (!(fields instanceof Fields)) invalid()
  return { fields, size: pos }
}
