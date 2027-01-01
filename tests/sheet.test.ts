import { readFile } from 'node:fs/promises'

import { writeSheet, readSheet, exportFormats } from 'psychpen/sheet'
import { it, describe, expect } from 'vite-plus/test'

const rows = [
  { 分组: '甲', 分数: 1 },
  { 分组: '乙', 分数: 2.5 },
  { 分组: '甲', 分数: -3 },
]
const bytes = (s: string) => new TextEncoder().encode(s).buffer

describe('表格适配器', () => {
  it.each(exportFormats)('%s 导出后可以读回中文和小数', async (type) => {
    const file = await writeSheet(rows, type, '问卷/分数')
    expect((await readSheet(file.buffer, type)).rows).toEqual(rows)
  })
  it('保留分隔符、换行和日期文本，空单元格标为缺失', async () => {
    const file = bytes('日期\t分组\t值\n2025/01/01\t"甲\n组"\t3\n2025/01/02\t乙\t\n')
    const data = (await readSheet(file, 'txt')).rows
    expect(data).toEqual([
      { 日期: '2025/01/01', 分组: '甲\n组', 值: 3 },
      { 日期: '2025/01/02', 分组: '乙', 值: undefined },
    ])
  })
  it('CSV 导入保留中文列名、分组和数值', async () => {
    const csv = bytes('分组,分数\n甲,1\n乙,2.5\n甲,-3')
    const { rows: data, cols } = await readSheet(csv, 'csv')
    expect(cols.map((c) => c.name)).toEqual(['分组', '分数'])
    expect(data).toEqual(rows)
  })

  it.each(['xlsx', 'csv'] as const)('%s 往返保留精度和特殊文本', async (format) => {
    const table = [
      { '编号;代号': '0007', 名称: '甲,"<组> &\n乙', 值: 1.12345678912345, 备注: '=1+2' },
      { '编号;代号': '0008', 名称: '前\r后', 值: 0, 备注: '_x0041_ &#13; 🙂', 新列: -0.00001 },
    ]
    const output = await writeSheet(table, format, "问卷/测量'结果")
    expect((await readSheet(output.buffer, format)).rows).toEqual(table)
  })
  // Independent writers catch incompatible file encodings.
  it.each([
    ['sample.dta', 'dta'],
    ['sample.parquet', 'parquet'],
    ['sample.sav', 'sav'],
    ['uncompressed.sav', 'sav'],
    ['sample.xls', 'xls'],
    ['stream.xlsx', 'xlsx'],
  ] as const)('导入 %s，保留缺失值', async (filename, type) => {
    const raw = await readFile('tests/fixtures/' + filename)
    const { rows: data } = await readSheet(raw, type)
    expect(data).toEqual([
      { score: 1, group: 'A' },
      { score: 2.5, group: 'B' },
      { score: -3, group: 'A' },
      { score: undefined, group: 'B' },
    ])
  })
})
