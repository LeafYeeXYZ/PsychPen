import { readFile } from 'node:fs/promises'

import { expect, it } from 'vite-plus/test'

import { parseDta } from '../src/lib/sheet/dta'

function field(name: string) {
  const bytes = Buffer.alloc(33)
  bytes.write(name)
  return bytes
}

// Release 115, big endian. Both columns share a label set, with codes -1 and 0.
function labelled() {
  const header = Buffer.alloc(109)
  header.set([115, 1, 1, 0, 0, 2, 0, 0, 0, 3])
  return Uint8Array.from(
    Buffer.concat([
      header,
      Buffer.from([251, 252]),
      field('left'),
      field('right'),
      Buffer.alloc(6 + 2 * 49),
      field('rating'),
      field('rating'),
      Buffer.alloc(2 * 81 + 5),
      Buffer.from([255, 0, 0, 0, 255, 255, 127, 0, 3]),
      Buffer.from([0, 0, 0, 33]),
      field('rating'),
      Buffer.alloc(3),
      Buffer.from('00000002000000090000000000000004ffffffff00000000', 'hex'),
      Buffer.from('low\0zero\0'),
    ]),
  ).buffer
}

it('旧版 DTA 保留有符号码、未标记的数值和缺失值，多列可以共享标签', () => {
  expect(parseDta(labelled())).toEqual([
    { left: 'low', right: 'zero' },
    { left: 'zero', right: 'low' },
    { left: null, right: 3 },
  ])
})

it('DTA 长字符串按变量和观测编号查找，允许多行引用同一段中文', async () => {
  const sample = await readFile('tests/fixtures/sample.dta')
  // Replace the eight-byte double with an equally wide strL reference in release 119.
  sample.writeUInt16LE(32768, sample.indexOf('<variable_types>') + '<variable_types>'.length)
  const data = sample.indexOf('<data>') + '<data>'.length
  for (let i = 0; i < 4; i++) sample.writeBigUInt64LE(i === 2 ? 0n : 0x1000001n, data + i * 9)
  const content = Buffer.from('调查记录'.repeat(200) + '\0')
  const record = Buffer.alloc(20)
  record.write('GSO')
  record.writeUInt32LE(1, 3)
  record.writeBigUInt64LE(1n, 7)
  record[15] = 130
  record.writeUInt32LE(content.length, 16)
  const insert = sample.indexOf('</strls>')
  for (let i = 11; i < 14; i++) {
    const p = sample.indexOf('<map>') + '<map>'.length + 8 * i
    sample.writeBigUInt64LE(sample.readBigUInt64LE(p) + BigInt(record.length + content.length), p)
  }
  const bytes = Buffer.concat([
    sample.subarray(0, insert),
    record,
    content,
    sample.subarray(insert),
  ])
  const rows = parseDta(Uint8Array.from(bytes).buffer)
  const value = '调查记录'.repeat(200)
  expect(rows.map((row) => row.score)).toEqual([value, value, '', value])
})

it('拒绝截断的 DTA 记录和超出文件大小的行数', () => {
  const file = labelled()
  for (const end of [2, 110, file.byteLength - 2])
    expect(() => parseDta(file.slice(0, end))).toThrow('DTA')
  new DataView(file).setUint32(6, 0x7fffffff)
  expect(() => parseDta(file)).toThrow('DTA')
})
