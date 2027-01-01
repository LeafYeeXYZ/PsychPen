import { readFileSync } from 'node:fs'

import { readXls } from 'psychpen/sheet'
import { expect, it } from 'vite-plus/test'

function words(...values: number[]) {
  const data = Buffer.alloc(values.length * 2)
  values.forEach((value, i) => data.writeUInt16LE(value, i * 2))
  return data
}

function record(id: number, ...parts: Buffer[]) {
  const data = Buffer.concat(parts)
  return Buffer.concat([words(id, data.length), data])
}

function biff(version: number, globals: Buffer[], cells: Buffer[]) {
  const start = record(0x0809, words(version, 5), Buffer.alloc(12))
  const end = record(0x000a)
  const sheet = record(0x0085, Buffer.alloc(6), Buffer.from([1, 0, 65]))
  const offset = start.length + sheet.length + Buffer.concat(globals).length + end.length
  sheet.writeUInt32LE(offset, 4)
  return Uint8Array.from(
    Buffer.concat([
      start,
      sheet,
      ...globals,
      end,
      record(0x0809, words(version, 0x10), Buffer.alloc(12)),
      ...cells,
      end,
    ]),
  ).buffer
}

it('XLS 字符串跨记录切换编码，保留稀疏列、带符号的 RK 数字和缓存的公式值', () => {
  const sst = record(0x00fc, words(4, 0, 4, 0, 3), Buffer.from([0, 65]))
  const tail = record(
    0x003c,
    Buffer.from([1]),
    Buffer.from('分数', 'utf16le'),
    ...['B', 'C', 'D'].map((name) =>
      Buffer.concat([words(1), Buffer.from([0]), Buffer.from(name)]),
    ),
  )
  const header = [0, 1, 2, 3].map((n) => record(0x00fd, words(3, n + 2, 0, n, 0)))
  const numbers = Buffer.alloc(12)
  numbers.writeInt32LE((-125 << 2) | 3, 2)
  numbers.writeInt32LE(0x40040000, 8)
  const { rows } = readXls(
    biff(
      0x0600,
      [sst, tail],
      [
        ...header,
        record(0x00bd, words(8, 2), numbers, words(3)),
        record(0x0205, words(8, 4, 0, 0)),
        record(0x0006, words(8, 5, 0, 0, 0, 0, 0xffff), Buffer.alloc(8)),
        record(0x0207, words(2), Buffer.from([1]), Buffer.from('文本', 'utf16le')),
        record(0x027e, words(9, 3, 0, 2, 0)),
      ],
    ),
  )
  expect(rows).toEqual([{ A分数: -1.25, B: 2.5, C: 0, D: '文本' }, { B: 0 }])
})

it('Excel 5 的文本按工作簿代码页解码', () => {
  const file = biff(
    0x0500,
    [record(0x0042, words(936))],
    [
      record(0x0204, words(0, 0, 0, 2), Buffer.from('id')),
      record(0x0204, words(0, 1, 0, 2), Buffer.from([0xb7, 0xd6])),
      record(0x0204, words(1, 1, 0, 1), Buffer.from('A')),
    ],
  )
  const { rows, cols } = readXls(file)
  expect(cols).toEqual([{ name: 'id' }, { name: '分' }])
  expect(rows).toEqual([{ 分: 'A' }])
})

it('拒绝加密、截断、缺少字符串或扇区链成环的 XLS', () => {
  expect(() => readXls(biff(0x0600, [record(0x002f)], []))).toThrow('密码')
  const file = Uint8Array.from(
    readFileSync(new URL('../../../tests/fixtures/sample.xls', import.meta.url)),
  )
  expect(() => readXls(file.buffer.slice(0, -128))).toThrow('XLS')
  const broken = biff(0x0600, [record(0x00fc, words(1, 0, 1, 0, 6), Buffer.from([0, 65]))], [])
  expect(() => readXls(broken)).toThrow('XLS')
  const view = new DataView(file.buffer)
  const fat = (view.getUint32(76, true) + 1) * 512
  const directory = view.getUint32(48, true)
  view.setUint32(fat + directory * 4, directory, true)
  expect(() => readXls(file.buffer)).toThrow('XLS')
})
