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
  it('JSON 保留嵌套值、特殊列名和导出缩进', async () => {
    const data = [{ ['__proto__']: '分组', scores: [1, null, -2.5], meta: { active: false } }]
    const file = await exportSheet(data, ExportTypes.JSON)
    expect(new TextDecoder().decode(file)).toBe(JSON.stringify(data, null, 2))
    expect((await parseSheet(file.buffer, ImportTypes.JSON)).rows).toEqual(data)
  })
  it('拒绝非记录类型的 JSON', async () => {
    await expect(parseSheet(bytes('[{"a":1},null]'), ImportTypes.JSON)).rejects.toThrow('JSON')
  })
  it('CSV 导入保留中文列名、分组和数值', async () => {
    const csv = bytes('分组,分数\n甲,1\n乙,2.5\n甲,-3')
    const { data, cols } = prepareRows((await parseSheet(csv, ImportTypes.CSV)).rows)
    expect(cols.map((c) => c.name)).toEqual(['分组', '分数'])
    expect(data).toEqual(rows)
  })

  it('文本支持 UTF-8 BOM、制表符、分号、显式分隔符以及跨行双引号', async () => {
    for (const separator of [',', ';', '\t', '|']) {
      const heading = ['"编号,原值"', '分组', '分数'].join(separator)
      const record = ['001', '"甲""组\r\n第二行"', '-1.25'].join(separator)
      const prefix = separator === '|' ? 'sep=|\r\n' : ''
      const source = bytes('\uFEFF' + prefix + heading + '\r\n' + record + '\r\n\r\n')
      expect((await parseSheet(source, ImportTypes.TXT)).rows).toEqual([
        { '编号,原值': '001', 分组: '甲"组\r\n第二行', 分数: '-1.25' },
      ])
    }
    const utf16 = Uint8Array.from(Buffer.from('\uFEFF姓名\t年龄\r甲\t22', 'utf16le'))
    expect((await parseSheet(utf16.buffer, ImportTypes.TXT)).rows).toEqual([
      { 姓名: '甲', 年龄: '22' },
    ])
  })
  it('跨块解析不整文件读取，保留 UTF-8、转义引号、换行和结尾字段', async () => {
    const size = 256 * 1024
    const start = 'a,b\r\n1,"'
    const padding = 'x'.repeat(size - start.length - 1)
    for (const [boundary, expected] of [
      ['""', '"'],
      ['🙂', '🙂'],
      ['\r\n', '\r\n'],
    ]) {
      const file = new File([start, padding, boundary, '甲"  \r\n2,乙'], 'data.csv')
      file.arrayBuffer = () => {
        throw new Error('Unexpected full file read')
      }
      expect((await parseSheet(file, ImportTypes.CSV)).rows).toEqual([
        { a: '1', b: padding + expected + '甲' },
        { a: '2', b: '乙' },
      ])
    }
  })
  it('跨块检测多行列名和分隔符，并保留 UTF-16 代理对', async () => {
    const name = 'a'.repeat(256 * 1024 - 2) + '\n,b'
    const text = new Blob(['"', name, '";列\r1;2'])
    expect((await parseSheet(text, ImportTypes.TXT)).rows).toEqual([{ [name]: '1', 列: '2' }])
    const start = '\uFEFFx\ty\n1\t'
    const value = 'x'.repeat(128 * 1024 - start.length - 1) + '🙂'
    const utf16 = Buffer.from(start + value, 'utf16le')
    for (const data of [utf16, Buffer.from(utf16).swap16()]) {
      expect((await parseSheet(new Blob([data]), ImportTypes.TXT)).rows).toEqual([
        { x: '1', y: value },
      ])
    }
  })
  it('跨块检查闭引号后的非法字符和未闭合的引号', async () => {
    const prefix = 'a,b\n1,"'.padEnd(256 * 1024 - 1, 'x')
    for (const ending of ['"错位', '""', '" "']) {
      await expect(parseSheet(new Blob([prefix, ending]), ImportTypes.CSV)).rejects.toThrow('引号')
    }
  })
  it('空白列名和重名列各自保留，原型属性也作为普通列读取', async () => {
    const file = bytes('x,x,x_1,x,,__proto__,constructor\n1,2,3,4,5,6,7')
    expect((await parseSheet(file, ImportTypes.CSV)).rows).toEqual([
      {
        x: '1',
        x_1: '2',
        x_1_1: '3',
        x_2: '4',
        __EMPTY: '5',
        ['__proto__']: '6',
        constructor: '7',
      },
    ])
  })
  it.each(['a,b\n1,"未结束', 'a,b\n1,"值"错位'])('拒绝引号错误的文本 %s', async (csv) => {
    await expect(parseSheet(bytes(csv), ImportTypes.CSV)).rejects.toThrow('引号')
  })
  it.each([ExportTypes.XLSX, ExportTypes.CSV])('%s 往返保留精度和特殊文本', async (format) => {
    const table = [
      { '编号;代号': '0007', 名称: '甲,"<组> &\n乙', 值: 1.12345678912345, 备注: '=1+2' },
      { '编号;代号': '0008', 名称: '前\r后', 值: 0, 备注: '_x0041_ &#13; 🙂', 新列: -0.00001 },
    ]
    const output = await exportSheet(table, format, "问卷/测量'结果")
    expect(prepareRows((await parseSheet(output.buffer, format)).rows).data).toEqual(table)
  })
  it('XLSX 正确处理 AA 列和布尔值，超长单元格不会静默截断', async () => {
    const row = Object.fromEntries(
      Array.from({ length: 27 }, (_, i) => ['字段' + i, i === 26 ? false : i]),
    )
    const output = await exportSheet([row], ExportTypes.XLSX)
    expect((await parseSheet(output.buffer, ImportTypes.XLSX)).rows).toEqual([row])
    await expect(exportSheet([{ 备注: '中'.repeat(32768) }], ExportTypes.XLSX)).rejects.toThrow(
      'A2',
    )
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
  // Independent writers catch incompatible file encodings.
  it.each([
    ['sample.dta', ImportTypes.DTA],
    ['sample.parquet', ImportTypes.PARQUET],
    ['sample.sav', ImportTypes.SAV],
    ['uncompressed.sav', ImportTypes.SAV],
    ['sample.xls', ImportTypes.XLS],
    ['stream.xlsx', ImportTypes.XLSX],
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
