import { expect, it } from 'vite-plus/test'

import { decodeBitPacked, decodeHybrid, decodeValues } from '../src/core/sheet/parquetValues'

const bytes = Uint8Array.of.bind(Uint8Array)
const text = (s: string) => new TextEncoder().encode(s)

it('Parquet 旧版位打包与混合编码的位序相反，末组允许填充', () => {
  const levels = [0, 1, 2, 3, 4, 5, 6, 7]
  expect(decodeBitPacked(bytes(5, 57, 119), 3, 8)).toEqual(levels)
  expect(decodeHybrid(bytes(4, 5, 3, 136, 198, 250), 3, 10)).toEqual([5, 5, ...levels])
  expect(decodeHybrid(bytes(3, 136, 198, 250), 3, 5)).toEqual(levels.slice(0, 5))
  expect(decodeHybrid(bytes(2, 255, 255, 255, 255), 32, 1)).toEqual([4294967295])
})

it('Parquet 布尔值和字典索引使用不同的长度前缀', () => {
  const values = [true, false, true]
  expect(decodeValues(bytes(5), 3, 0, { type: 0 })).toEqual(values)
  expect(decodeValues(bytes(2, 0, 0, 0, 3, 5), 3, 3, { type: 0 })).toEqual(values)
  expect(decodeValues(bytes(1, 3, 5), 3, 8, { type: 1 }, [0, 10])).toEqual([10, 0, 10])
  expect(decodeValues(bytes(0, 4), 2, 2, { type: 2 }, [-1n])).toEqual([-1n, -1n])
  expect(decodeValues(bytes(0, 2), 1, 8, { type: 6 }, [null])).toEqual([null])
})

it('Parquet 字节流拆分后按小端读取，保留整数精度和原始字节', () => {
  const floats = bytes(99, 0, 0, 0, 0, 128, 0, 63, 192).subarray(1)
  expect(decodeValues(floats, 2, 9, { type: 4 })).toEqual([1, -2])
  expect(decodeValues(bytes(1, 3, 2, 4), 2, 9, { type: 7, typeLength: 2 })).toEqual([
    bytes(1, 2),
    bytes(3, 4),
  ])
  const minimum = bytes(0, 0, 0, 0, 0, 0, 0, 128)
  expect(decodeValues(minimum, 1, 0, { type: 2 })).toEqual([-(1n << 63n)])
  const stamp = new Uint8Array(12).fill(20)
  expect(decodeValues(stamp, 1, 0, { type: 3 })).toEqual([stamp])
  const words = bytes(99, 1, 0, 0, 0, 65, 0, 0, 0, 0).subarray(1)
  expect(decodeValues(words, 2, 0, { type: 6 })).toEqual([text('A'), bytes()])
})

it('Parquet 差分整数按物理位宽回绕，忽略未使用的小块宽度', () => {
  const ints = bytes(128, 1, 4, 2, 254, 255, 255, 255, 15, 2, 0, 255, 255, 255)
  expect(decodeValues(ints, 2, 5, { type: 1 })).toEqual([2147483647, -2147483648])
  const payload = new Uint8Array(32 * 8).fill(255, 8, 16)
  const longs = bytes(128, 1, 4, 3, 0, ...new Uint8Array(9).fill(255), 1, 64, 0, 0, 0, ...payload)
  expect(decodeValues(longs, 3, 5, { type: 2 })).toEqual([0n, -(1n << 63n), -1n])
  expect(() => decodeValues(longs.subarray(0, -1), 3, 5, { type: 2 })).toThrow(/Parquet/)
})

it('Parquet 差分字符串按前一项的字节前缀拼接，拒绝越界前缀', () => {
  const prefixes = bytes(128, 1, 4, 2, 0, 4, 0, 0, 0, 0)
  const suffixes = bytes(128, 1, 4, 2, 8, 3, 0, 0, 0, 0, ...text('axisle'))
  expect(decodeValues(suffixes, 2, 6, { type: 6 })).toEqual([text('axis'), text('le')])
  const data = bytes(...prefixes, ...suffixes)
  expect(decodeValues(data, 2, 7, { type: 7, typeLength: 4 })).toEqual([text('axis'), text('axle')])
  data[5] = 10
  expect(() => decodeValues(data, 2, 7, { type: 6 })).toThrow(/Parquet/)
})

it('Parquet 拒绝截断、无效游程、异常长度和越界字典索引', () => {
  for (const data of [bytes(0), bytes(3), bytes(2, 2), bytes(4, 1), bytes(128)])
    expect(() => decodeHybrid(data, 1, 1)).toThrow(/Parquet/)
  expect(() => decodeValues(bytes(1, 2, 1), 1, 8, { type: 1 }, [0])).toThrow(/Parquet/)
  expect(() => decodeValues(bytes(255, 255, 255, 127), 1, 0, { type: 6 })).toThrow(/Parquet/)
  expect(() => decodeValues(bytes(128, 1, 0, 1, 0), 1, 5, { type: 1 })).toThrow(/Parquet/)
  expect(() => decodeHybrid(bytes(2), 0, 2 ** 31)).toThrow(/Parquet/)
})
