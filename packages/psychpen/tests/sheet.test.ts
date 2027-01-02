import { readFile } from 'node:fs/promises'

import { setMessageLanguage } from 'psychpen/locale'
import {
  matchesMissingCode,
  prepareRows,
  readCsv,
  readDta,
  readJson,
  readParquet,
  readSav,
  readSheet,
  readXls,
  readXlsx,
  writeCsv,
  writeJson,
  writeXlsx,
  writeSheet,
} from 'psychpen/sheet'
import { it, describe, expect } from 'vite-plus/test'

const bytes = (s: string) => new TextEncoder().encode(s).buffer
const fixture = (name: string) =>
  readFile(new URL('../../../tests/fixtures/' + name, import.meta.url))

function subview(data: Uint8Array) {
  return Buffer.concat([Buffer.from('prefix'), data, Buffer.from('suffix')]).subarray(6, -6)
}

describe('表格读写', () => {
  it('缺失码保留带前导零的整数文本，普通数值仍可匹配文本', () => {
    for (const [v, s] of [
      [1, '001'],
      [-2, '-002'],
      [3, '+03'],
      [0, '00'],
    ] as const) {
      expect(matchesMissingCode(v, s)).toBe(false)
      expect(matchesMissingCode(s, v)).toBe(false)
      expect(matchesMissingCode(s, s)).toBe(true)
    }
    expect(matchesMissingCode(0, '')).toBe(false)
    expect(matchesMissingCode('-99', -99)).toBe(true)
    expect(matchesMissingCode(-99, '-99.0')).toBe(true)
    expect(matchesMissingCode(0.3, '0.30')).toBe(true)
  })
  it('直接读取和按格式读取默认转换数值，可按需保留原文', async () => {
    const csv = bytes(' id ,score,code,time,blank\n001,3.5,-002,1700000000000,  ')
    const expected = {
      id: '001',
      score: 3.5,
      code: '-002',
      time: '1700000000000',
      blank: undefined,
    }
    expect((await readCsv(csv)).rows).toStrictEqual([expected])
    expect((await readSheet(csv, 'csv')).rows).toStrictEqual([expected])
    const original = await readSheet(csv, 'csv', { raw: true })
    expect(original.rows).toEqual([
      { ' id ': '001', score: '3.5', code: '-002', time: '1700000000000', blank: '  ' },
    ])
    expect(prepareRows(original.rows).rows).toStrictEqual([expected])
    expect(original.rows[0].score).toBe('3.5')
  })
  it('列名按首次出现排列，修剪后重名会报错', async () => {
    expect(prepareRows([{ ' x ': '1' }, { y: true }]).cols).toEqual([{ name: 'x' }, { name: 'y' }])
    await expect(readCsv(bytes('x, x \n1,2'))).rejects.toThrow('重复')
  })
  it.each(['csv', 'xlsx'] as const)('%s 按表头保留首行缺失和整列缺失的变量', async (format) => {
    const file = await writeSheet(
      [
        { a: null, b: 2, c: null },
        { a: 1, b: 3 },
      ],
      format,
    )
    const cols = [{ name: 'a' }, { name: 'b' }, { name: 'c' }]
    const sheet = await readSheet(file, format)
    expect(sheet.cols).toEqual(cols)
    expect(sheet.rows).toEqual([{ b: 2 }, { a: 1, b: 3 }])
    expect((await readSheet(file, format, { raw: true })).cols).toEqual(cols)
    expect((await readSheet(await writeSheet(sheet.rows, format), format)).cols).toEqual(cols)
  })
  it('列名按表头排序，默认拒绝空数据和修剪后重名的空列', async () => {
    const header = bytes('2,1,3\n')
    await expect(readCsv(header)).rejects.toThrow('没有找到有效的数据行')
    expect((await readCsv(header, { raw: true })).cols.map((c) => c.name)).toEqual(['2', '1', '3'])
    expect((await readCsv(bytes('2,1,3\n,2,3'))).cols.map((c) => c.name)).toEqual(['2', '1', '3'])
    await expect(readCsv(bytes('a, a \n1,'))).rejects.toThrow('重复')
    expect(() => readJson(bytes('[]'))).toThrow('没有找到有效的数据行')
  })
  it('JSON 在解析前保留不安全的整数，跳过字符串、小数和科学计数法', () => {
    const file = bytes(
      String.raw`[{"id":9007199254740992,"nested":[-9223372036854775808],"text":"\",9007199254740993]"},{"id":9007199254740993,"safe":9007199254740991,"x":0.1234567890123456,"y":1234567890123456e-15}]`,
    )
    const { rows } = readJson(file)
    expect(rows.map((row) => row.id)).toEqual(['9007199254740992', '9007199254740993'])
    expect(rows[0].nested).toBe('["-9223372036854775808"]')
    const raw = readJson(file, { raw: true }).rows
    expect(raw[0]).toEqual({
      id: '9007199254740992',
      nested: ['-9223372036854775808'],
      text: '",9007199254740993]',
    })
    expect(raw[1]).toEqual({
      id: '9007199254740993',
      safe: Number.MAX_SAFE_INTEGER,
      x: 0.1234567890123456,
      y: 1.234567890123456,
    })
    expect(() => readJson(bytes('[{"id":09007199254740993}]'))).toThrow()
  })
  it('按当前语言提示不支持的读写格式', async () => {
    // @ts-expect-error JavaScript callers may supply an unknown extension.
    await expect(readSheet(bytes(''), 'unknown')).rejects.toThrow('不支持的文件格式：unknown')
    setMessageLanguage('en')
    try {
      // @ts-expect-error SAV is only supported for input.
      await expect(writeSheet([], 'sav')).rejects.toThrow('Unsupported file format: sav')
    } finally {
      setMessageLanguage('zh')
    }
  })
  it.each([
    ['sample.dta', 'dta', readDta],
    ['sample.sav', 'sav', readSav],
    ['uncompressed.sav', 'sav', readSav],
    ['sample.xls', 'xls', readXls],
    ['stream.xlsx', 'xlsx', readXlsx],
    ['sample.parquet', 'parquet', readParquet],
  ] as const)('%s 仅解析指定的 Buffer 子区间，结果与 Blob 相同', async (name, format, read) => {
    const data = await fixture(name)
    const direct = await read(subview(data))
    expect(direct.rows).toEqual([
      { score: 1, group: 'A' },
      { score: 2.5, group: 'B' },
      { score: -3, group: 'A' },
      { score: undefined, group: 'B' },
    ])
    expect(await readSheet(new Blob([data]), format)).toEqual(direct)
  })
  it('JSON 保留嵌套值、特殊列名和导出缩进', () => {
    const data = [{ ['__proto__']: '分组', scores: [1, null, -2.5], meta: { active: false } }]
    const file = writeJson(data)
    expect(new TextDecoder().decode(file)).toBe(JSON.stringify(data, null, 2))
    expect(readJson(subview(file), { raw: true }).rows).toEqual(data)
    expect(readJson(file).rows).toEqual([
      { ['__proto__']: '分组', scores: '[1,null,-2.5]', meta: '{"active":false}' },
    ])
  })
  it('拒绝非记录类型的 JSON', async () => {
    await expect(readSheet(bytes('[{"a":1},null]'), 'json')).rejects.toThrow('JSON')
  })
  it('读写数据时保留长整数、嵌套长整数和双精度小数', async () => {
    const id = 9223372036854775807n
    const score = 1.1234567891234566
    const rows = [{ id, score, items: [id, null] }]
    const text = { id: String(id), score, items: '["9223372036854775807",null]' }
    expect((await readCsv(subview(writeCsv(rows)))).rows).toEqual([text])
    expect((await readXlsx(await writeXlsx(rows))).rows).toEqual([text])
    expect(readJson(writeJson(rows)).rows).toEqual([text])
  })
  it('文本支持 UTF-8 BOM、制表符、分号、显式分隔符以及跨行双引号', async () => {
    for (const separator of [',', ';', '\t', '|']) {
      const heading = ['"编号,原值"', '分组', '分数'].join(separator)
      const record = ['001', '"甲""组\r\n第二行"', '-1.25'].join(separator)
      const prefix = separator === '|' ? 'sep=|\r\n' : ''
      const source = bytes('\uFEFF' + prefix + heading + '\r\n' + record + '\r\n\r\n')
      expect((await readCsv(source)).rows).toEqual([
        { '编号,原值': '001', 分组: '甲"组\r\n第二行', 分数: -1.25 },
      ])
    }
    const utf16 = Uint8Array.from(Buffer.from('\uFEFF姓名\t年龄\r甲\t22', 'utf16le'))
    expect((await readSheet(utf16.buffer, 'txt')).rows).toEqual([{ 姓名: '甲', 年龄: 22 }])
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
      expect((await readCsv(file)).rows).toEqual([
        { a: 1, b: padding + expected + '甲' },
        { a: 2, b: '乙' },
      ])
    }
  })
  it('跨块检测多行列名和分隔符，并保留 UTF-16 代理对', async () => {
    const name = 'a'.repeat(256 * 1024 - 2) + '\n,b'
    const text = new Blob(['"', name, '";列\r1;2'])
    expect((await readSheet(text, 'txt')).rows).toEqual([{ [name]: 1, 列: 2 }])
    const start = '\uFEFFx\ty\n1\t'
    const value = 'x'.repeat(128 * 1024 - start.length - 1) + '🙂'
    const utf16 = Buffer.from(start + value, 'utf16le')
    for (const data of [utf16, Buffer.from(utf16).swap16()]) {
      expect((await readSheet(new Blob([data]), 'txt')).rows).toEqual([{ x: 1, y: value }])
    }
  })
  it('跨块检查闭引号后的非法字符和未闭合的引号', async () => {
    const prefix = 'a,b\n1,"'.padEnd(256 * 1024 - 1, 'x')
    for (const ending of ['"错位', '""', '" "']) {
      await expect(readSheet(new Blob([prefix, ending]), 'csv')).rejects.toThrow('引号')
    }
  })
  it('空白列名和重名列各自保留，原型属性也作为普通列读取', async () => {
    const file = bytes('x,x,x_1,x,,__proto__,constructor\n1,2,3,4,5,6,7')
    expect((await readCsv(file)).rows).toEqual([
      {
        x: 1,
        x_1: 2,
        x_1_1: 3,
        x_2: 4,
        __EMPTY: 5,
        ['__proto__']: 6,
        constructor: 7,
      },
    ])
  })
  it.each(['a,b\n1,"未结束', 'a,b\n1,"值"错位'])('拒绝引号错误的文本 %s', async (csv) => {
    await expect(readSheet(bytes(csv), 'csv')).rejects.toThrow('引号')
  })
  it('XLSX 正确处理 AA 列和布尔值，超长单元格不会静默截断', async () => {
    const row = Object.fromEntries(
      Array.from({ length: 27 }, (_, i) => ['字段' + i, i === 26 ? false : i]),
    )
    const output = await writeXlsx([row])
    expect((await readXlsx(output, { raw: true })).rows).toEqual([row])
    expect((await readXlsx(output)).rows[0].字段26).toBe(0)
    await expect(writeSheet([{ 备注: '中'.repeat(32768) }], 'xlsx')).rejects.toThrow('A2')
  })
  it('SAV 跨块中文保留原文，长变量名、值标签、系统和用户缺失码保持对应', async () => {
    const file = Uint8Array.from(await fixture('utf8.sav')).buffer
    const { fields, rows: result } = readSav(file)
    expect(fields?.map((field) => field.name)).toEqual([
      'participant_id',
      'condition',
      'item_01_score',
      'item_30_score',
    ])
    expect(fields?.map((field) => field.scale)).toEqual([undefined, 'nominal', 'ordinal', 'scale'])
    expect(fields?.[2]).toMatchObject({
      label: '第 1 题',
      codes: [-99],
      values: [
        [1, '很不同意'],
        [5, '很同意'],
      ],
    })
    expect(result).toEqual([
      {
        participant_id: 1,
        condition: '中文对照组',
        item_01_score: undefined,
        item_30_score: 37.125,
      },
      { participant_id: 2, condition: '干预组-第二阶段', item_01_score: 2, item_30_score: 38.5 },
      { participant_id: 3, condition: '未分组', item_01_score: -99, item_30_score: 39.875 },
      { participant_id: 4, condition: undefined, item_01_score: 4, item_30_score: 41.25 },
      { participant_id: 5, condition: '中文对照组', item_01_score: 5, item_30_score: 42.625 },
    ])
  })
  it.each(['utf8.sav', 'uncompressed.sav'])(
    '拒绝 %s 被截断的字典或数据区，不返回部分记录',
    async (name) => {
      const raw = Uint8Array.from(await fixture(name))
      for (const end of [100, 191, raw.length - 24]) {
        await expect(readSheet(raw.buffer.slice(0, end), 'sav')).rejects.toThrow('SAV 文件不完整')
      }
    },
  )
  it('拒绝无法识别的 SAV 文件头和压缩方式', async () => {
    const file = Uint8Array.from(await fixture('sample.sav')).buffer
    new DataView(file).setInt32(72, 2, true)
    await expect(readSheet(file, 'sav')).rejects.toThrow('不支持这种 SPSS 压缩方式')
    await expect(readSheet(new ArrayBuffer(200), 'sav')).rejects.toThrow('无法识别 SAV 文件头')
  })
})
