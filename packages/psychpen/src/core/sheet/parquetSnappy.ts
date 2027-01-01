import { tx } from '../../locale.ts'

function invalid(): never {
  throw new Error(tx('Parquet 的 Snappy 压缩数据无效', 'Invalid Snappy data in Parquet file'))
}

// Parquet pages use raw Snappy blocks, without a framing layer.
export function unsnappy(data: Uint8Array, expected: number) {
  let pos = 0
  let size = 0
  for (;;) {
    if (pos >= data.length || pos === 5) invalid()
    const byte = data[pos++]
    size += (byte & 127) * 2 ** ((pos - 1) * 7)
    if (byte < 128) break
  }
  // Even the longest copy emits at most 64 bytes per three encoded bytes.
  if (size !== expected || size > ((data.length - pos) * 64) / 3) invalid()
  const output = new Uint8Array(size)
  let written = 0

  function read(width: number) {
    if (pos + width > data.length) invalid()
    let n = 0
    for (let i = 0; i < width; i++) n |= data[pos++] << (8 * i)
    return n >>> 0
  }

  while (pos < data.length) {
    const tag = data[pos++]
    const kind = tag & 3
    const code = tag >>> 2
    if (kind === 0) {
      const length = 1 + (code < 60 ? code : read(code - 59))
      if (pos + length > data.length || written + length > size) invalid()
      output.set(data.subarray(pos, pos + length), written)
      pos += length
      written += length
    } else {
      const length = kind === 1 ? 4 + (code & 7) : 1 + code
      const distance = kind === 1 ? ((tag & 224) << 3) + read(1) : read(kind === 2 ? 2 : 4)
      if (!distance || distance > written || written + length > size) invalid()
      // Copies can overlap, repeating the bytes emitted earlier in this same run.
      for (let i = 0; i < length; i++, written++) output[written] = output[written - distance]
    }
  }
  if (written !== size) invalid()
  return output
}
