import { readFile } from 'node:fs/promises'

import { readParquet } from 'psychpen/sheet'
import { expect, it } from 'vite-plus/test'

import { unsnappy } from '../src/core/sheet/parquetSnappy'

it('Parquet v2 跨行组保留日期、定点数、布尔值、空列表和缺失值', async () => {
  const file = Uint8Array.from(
    await readFile(new URL('../../../tests/fixtures/mixed.parquet', import.meta.url)),
  )
  expect(readParquet(file).rows[0]).toStrictEqual({
    编号: 1,
    ['__proto__']: 1,
    score: 1.25,
    day: '2024-01-01T00:00:00.000Z',
    组别: '甲',
    items: '["1",null,"3"]',
  })
  const { rows } = readParquet(file, { raw: true })
  expect(rows).toEqual([
    {
      编号: 1n,
      ['__proto__']: true,
      score: 1.25,
      day: new Date('2024-01-01'),
      组别: '甲',
      items: [1n, null, 3n],
    },
    { 编号: null, ['__proto__']: false, score: null, day: null, 组别: '乙', items: [] },
    {
      编号: 3n,
      ['__proto__']: null,
      score: -1.23,
      day: new Date('2024-01-02'),
      组别: null,
      items: null,
    },
    {
      编号: 4n,
      ['__proto__']: false,
      score: 0,
      day: new Date('2024-01-03'),
      组别: '乙',
      items: [4n],
    },
  ])
})

it('Parquet 拒绝错误文件头、截断的页和越界的元数据', async () => {
  const file = Uint8Array.from(
    await readFile(new URL('../../../tests/fixtures/sample.parquet', import.meta.url)),
  )
  for (const data of [
    file.slice(1),
    file.slice(0, -1),
    file.slice().fill(0, 4, 20),
    file.slice().fill(255, -8, -4),
  ])
    expect(() => readParquet(data)).toThrow('Parquet')
})

it('Snappy 支持重叠复制和三种偏移量宽度', () => {
  const block = Uint8Array.of(14, 4, 65, 66, 1, 2, 14, 2, 0, 15, 2, 0, 0, 0)
  expect(new TextDecoder().decode(unsnappy(block, 14))).toBe('AB'.repeat(7))
  const long = Uint8Array.of(128, 1, 240, 127, ...new Uint8Array(128).fill(65))
  expect(unsnappy(long, 128)).toEqual(long.slice(4))
  for (const bad of [block.slice(0, -1), block.slice().fill(0, 5, 6), block.slice().fill(3, 5, 6)])
    expect(() => unsnappy(bad, 14)).toThrow('Snappy')
  expect(() => unsnappy(block, 13)).toThrow('Snappy')
})
