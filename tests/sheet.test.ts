import { readFile } from 'node:fs/promises'

import { it, describe, expect } from 'vite-plus/test'

import { prepareRows } from '../src/lib/calculates/pipeline'
import { exportSheet, parseSheet, ExportTypes, ImportTypes } from '../src/lib/sheet'

const rows = [
  { 分组: '甲', 分数: 1 },
  { 分组: '乙', 分数: 2.5 },
  { 分组: '甲', 分数: -3 },
]
const bytes = (s: string) => new TextEncoder().encode(s).buffer

describe('表格适配器', () => {
  it.each(Object.values(ExportTypes))('%s 导出后可以读回中文和小数', async (type) => {
    const file = await exportSheet(rows, type, '问卷/分数')
    expect(prepareRows((await parseSheet(file.buffer, type)).rows).data).toEqual(rows)
  })
  it('保留分隔符、换行和日期文本，空单元格标为缺失', async () => {
    const file = bytes('日期\t分组\t值\n2025/01/01\t"甲\n组"\t3\n2025/01/02\t乙\t\n')
    const data = prepareRows((await parseSheet(file, ImportTypes.TXT)).rows).data
    expect(data).toEqual([
      { 日期: '2025/01/01', 分组: '甲\n组', 值: 3 },
      { 日期: '2025/01/02', 分组: '乙', 值: undefined },
    ])
  })
  it('拒绝非记录类型的 JSON', async () => {
    await expect(parseSheet(bytes('[{"a":1},null]'), ImportTypes.JSON)).rejects.toThrow('JSON')
  })
  it('CSV 导入保留中文列名、分组和数值', async () => {
    const raw = await readFile('tests/fixtures/demo.csv')
    const { data, cols } = prepareRows(
      (await parseSheet(Uint8Array.from(raw).buffer, ImportTypes.CSV)).rows,
    )
    expect(data).toHaveLength(300)
    expect(cols).toHaveLength(18)
    expect(data[0]).toMatchObject({ 阅读兴趣: 50.5, 自主支持: 55.1, 组别: '自主阅读' })
  })
  it('SAV 跨块中文保留原文，长变量名、值标签、系统和用户缺失码保持对应', async () => {
    const file = Uint8Array.from(await readFile('tests/fixtures/utf8.sav')).buffer
    const { fields, rows: result } = await parseSheet(file, ImportTypes.SAV)
    expect(fields?.map((field) => field.name)).toEqual([
      'participant_id',
      'condition',
      'item_01_score',
      'item_30_score',
    ])
    expect(fields?.map((field) => field.scale)).toEqual([undefined, '称名', '等级', '标度'])
    expect(fields?.[2]).toMatchObject({
      label: '第 1 题',
      codes: [-99],
      values: [
        [1, '很不同意'],
        [5, '很同意'],
      ],
    })
    expect(result).toEqual([
      { participant_id: 1, condition: '中文对照组', item_01_score: null, item_30_score: 37.125 },
      { participant_id: 2, condition: '干预组-第二阶段', item_01_score: 2, item_30_score: 38.5 },
      { participant_id: 3, condition: '未分组', item_01_score: -99, item_30_score: 39.875 },
      { participant_id: 4, condition: '', item_01_score: 4, item_30_score: 41.25 },
      { participant_id: 5, condition: '中文对照组', item_01_score: 5, item_30_score: 42.625 },
    ])
  })
  it.each(['utf8.sav', 'uncompressed.sav'])(
    '拒绝 %s 被截断的字典或数据区，不返回部分记录',
    async (name) => {
      const raw = Uint8Array.from(await readFile('tests/fixtures/' + name))
      for (const end of [100, 191, raw.length - 24]) {
        await expect(parseSheet(raw.buffer.slice(0, end), ImportTypes.SAV)).rejects.toThrow(
          'SAV 文件不完整',
        )
      }
    },
  )
  it('拒绝无法识别的 SAV 文件头和压缩方式', async () => {
    const file = Uint8Array.from(await readFile('tests/fixtures/sample.sav')).buffer
    new DataView(file).setInt32(72, 2, true)
    await expect(parseSheet(file, ImportTypes.SAV)).rejects.toThrow('不支持这种 SPSS 压缩方式')
    await expect(parseSheet(new ArrayBuffer(200), ImportTypes.SAV)).rejects.toThrow(
      '无法识别 SAV 文件头',
    )
  })
  // Independent fixtures from pyreadstat, PyArrow and xlwt catch incompatible file encodings.
  it.each([
    ['sample.dta', ImportTypes.DTA],
    ['sample.parquet', ImportTypes.PARQUET],
    ['sample.sav', ImportTypes.SAV],
    ['uncompressed.sav', ImportTypes.SAV],
    ['sample.xls', ImportTypes.XLS],
  ] as const)('导入 %s，保留缺失值', async (filename, type) => {
    const raw = await readFile('tests/fixtures/' + filename)
    const { data } = prepareRows((await parseSheet(Uint8Array.from(raw).buffer, type)).rows)
    expect(data).toEqual([
      { score: 1, group: 'A' },
      { score: 2.5, group: 'B' },
      { score: -3, group: 'A' },
      { score: undefined, group: 'B' },
    ])
  })
})
