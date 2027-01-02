import { describe, expect, it } from 'vite-plus/test'

import { compileExpression } from '../src/lib/calculates/expression'
import { splitGroups, twoGroups } from '../src/lib/calculates/groups'
import { calculate, computeColumn, prepareRows } from '../src/lib/calculates/pipeline'
import { displayValue } from '../src/lib/utils'
import type { Variable } from '../src/types'

describe('原始数据、变量和筛选', () => {
  it('大基线上的中心化和标准化使用筛选前有效值，并保留缺失位置', () => {
    const base = 1.7e15
    const data = [{ x: base + 6 }, { x: -1 }, ...Array.from({ length: 10 }, () => ({ x: base }))]
    const { dataRows, dataCols, unfiltered } = calculate(
      [{ name: 'x', missingValues: [-1], subVars: { center: true, standard: true } }],
      data,
      ':::x_标准化::: > 3',
    )
    expect(dataRows).toHaveLength(1)
    expect(dataRows[0].x_中心化).toBeCloseTo(60 / 11, 14)
    expect(dataRows[0].x_标准化).toBeCloseTo(10 / Math.sqrt(11), 14)
    expect(unfiltered[1].x_标准化).toBeUndefined()
    expect(unfiltered[1].x_中心化).toBeUndefined()
    expect(unfiltered[2].x_中心化).toBeCloseTo(-6 / 11, 14)
    expect(dataCols.find((col) => col.name === 'x')?.std).toBeCloseTo(6 / Math.sqrt(11), 14)
  })

  it('只读筛选共用源行，写入型转换隔离数据', () => {
    const { rows: data, cols } = prepareRows([{ x: 1 }, { x: 2 }, { x: 3 }])
    const original = structuredClone(data)
    data.forEach(Object.freeze)
    expect(calculate(cols, data).dataRows).toBe(data)
    expect(calculate(cols, data, ':::x::: > 1').dataRows[0]).toBe(data[1])
    const { dataRows } = calculate(
      [{ name: 'x', missingValues: [1], subVars: { center: true } }],
      data,
    )
    expect(dataRows[0].x).toBeUndefined()
    expect(dataRows[1].x_中心化).toBe(-0.5)
    expect(data).toEqual(original)
  })

  it('预览隐藏浮点尾差并保留极小值，原始数值不变', () => {
    const { rows: data, cols } = prepareRows([{ a: 0.1, b: 0.2 }])
    const result = computeColumn('sum', ':::a::: + :::b:::', cols, data, data)
    expect(result[0].sum).toBe(0.1 + 0.2)
    expect(displayValue(result[0].sum)).toBe('0.3')
    expect(displayValue(0.000001)).toBe('0.000001')
    expect(displayValue('00013')).toBe('00013')
    expect(displayValue(undefined, '缺失')).toBe('缺失')
  })
  it('保留零开头的编号和嵌套的大整数，空白按缺失处理', () => {
    const { rows: data } = prepareRows([{ 编号: '001', 分数: '  ', 补充: [9007199254740993n] }])
    expect(data).toEqual([{ 编号: '001', 分数: undefined, 补充: '["9007199254740993"]' }])
  })
  it('毫秒时间戳按原规则保留文本，可用表达式生成以秒计的数值列', () => {
    const { rows: data, cols } = prepareRows([
      { 时间戳: 1700000000123 },
      { 时间戳: '1700000002123' },
    ])
    const result = computeColumn('秒', ':::时间戳::: / 1000', cols, data, data)
    expect(result).toEqual([
      { 时间戳: '1700000000123', 秒: 1700000000.123 },
      { 时间戳: '1700000002123', 秒: 1700000002.123 },
    ])
  })
  it('读取异构记录，处理空白、嵌套字段和大整数', () => {
    const { cols, rows: data } = prepareRows([
      { ' 组别 ': 'A', 分数: '' },
      { ' 组别 ': 'B', 分数: '0', 备注: { 值: '甲' }, 序号: 9007199254740993n },
    ])
    expect(cols.map((v) => v.name)).toEqual(['组别', '分数', '备注', '序号'])
    expect(data).toEqual([
      { 组别: 'A', 分数: undefined },
      { 组别: 'B', 分数: 0, 备注: '{"值":"甲"}', 序号: '9007199254740993' },
    ])
    expect(() => prepareRows([{ ' a ': 1 }, { a: 2 }])).toThrow('重复')
    expect(() => prepareRows([{ ' ': 1 }])).toThrow('请填写空白列的列名')
    expect(() => prepareRows([])).toThrow('数据行')
  })
  it('混合类型、列名和连续不同有效数逐列独立，重复众数取最小', () => {
    const rows = [
      { x: 3, y: 1, z: 'A', w: 2 },
      { x: 4, y: 7, z: 'A', w: undefined },
      { x: 4, z: 1, w: undefined },
      { x: 3, z: undefined, w: undefined },
    ]
    const { dataCols } = calculate(
      ['x', 'y', 'z', 'w'].map((name) => ({ name })),
      rows,
    )
    expect(dataCols[0]).toMatchObject({ unique: 2, mode: 3, q2: 3.5 })
    expect(dataCols[1]).toMatchObject({ valid: 2, mode: undefined, q2: 4 })
    expect(dataCols[2]).toMatchObject({ unique: 2, valid: 3, missing: 1, type: '称名或等级数据' })
    expect(dataCols[3]).toMatchObject({ valid: 1, mode: 2, q3: 2 })
    const named = prepareRows([{ ['__proto__']: '007', constructor: 1 }, { ['__proto__']: '002' }])
    expect(Object.hasOwn(named.rows[0], '__proto__')).toBe(true)
    expect(named.rows[0]['__proto__']).toBe('007')
  })
  it('以原始数据重算缺失值，清除设置后恢复原值', () => {
    const { rows: data, cols } = prepareRows([{ x: -1 }, { x: 999 }, { x: 1 }])
    const settings: Variable[] = [
      {
        name: 'x',
        missingValues: ['999'],
        missingMethod: '均值插值',
        subVars: { center: true, standard: true },
      },
    ]
    const { dataCols, dataRows } = calculate(settings, data)
    expect(dataCols.find((v) => v.name === 'x')).toMatchObject({ mean: 0, std: 1, missing: 0 })
    expect(dataRows[1]).toEqual({ x: 0, x_标准化: 0, x_中心化: 0 })
    expect(data[1]).toEqual({ x: 999 })
    expect(calculate(cols, data).dataRows).toEqual(data)
  })
  it('变量全部缺失时清除过期均值，与唯一有效观测区分', () => {
    const data = [{ x: 4 }, { x: 4 }]
    const original = calculate([{ name: 'x' }], data)
    const after = calculate([{ ...original.dataCols[0], missingValues: [4] }], data)
    expect(after.dataCols[0].mean).toBeUndefined()
    expect(after.dataCols[0].valid).toBe(0)
    const single = calculate([{ name: 'x' }], data.slice(0, 1)).dataCols[0]
    expect(single.q2).toBe(4)
    expect(single.std).toBeUndefined()
  })
  it('以参考变量的有效配对数据进行最近邻和拉格朗日插值', () => {
    const data = [
      { x: 0, y: 0 },
      { x: 1, y: undefined },
      { x: 3, y: 6 },
      { x: undefined, y: undefined },
    ]
    const col: Variable = { name: 'y', missingMethod: '最临近点插值法', missingRefer: 'x' }
    expect(calculate([{ name: 'x' }, col], data).dataRows[1].y).toBe(0)
    const lagrange = calculate([{ name: 'x' }, { ...col, missingMethod: '拉格朗日插值法' }], data)
    expect(lagrange.dataRows.map((row) => row.y)).toEqual([0, 2, 6, undefined])
  })
  it('插值复用有序参考点，等距取首行，拉格朗日合并重复参考值', () => {
    const data = [
      { x: 4, y: 8 },
      { x: 4, y: 12 },
      { x: 0, y: 0 },
      { x: 2, y: undefined },
      { x: 4, y: undefined },
      { x: undefined, y: undefined },
    ]
    const x: Variable = { name: 'x', missingMethod: '均值插值' }
    const y: Variable = { name: 'y', missingMethod: '最临近点插值法', missingRefer: 'x' }
    const rows = calculate([x, y], data).dataRows
    expect(rows.map((r) => r.y)).toEqual([8, 12, 0, 8, 8, undefined])
    expect(calculate([y, x], data).dataRows).toEqual(rows)
    const lagrange = calculate([x, { ...y, missingMethod: '拉格朗日插值法' }], data)
    expect(lagrange.dataRows.map((r) => r.y)).toEqual([8, 12, 0, 5, 10, undefined])
  })
  it('数值分组按实际数值排序，包括负数和小数', () => {
    const rows = [-1, -2, 1.25, 1.5].map((group) => ({ group, value: 1 }))
    expect(splitGroups(rows, 'value', 'group').groups).toEqual(['-2', '-1', '1.25', '1.5'])
  })
  it('两组检验忽略首行缺失组别和缺失测量，按水平排序并要求足够的样本', () => {
    const rows = [
      { x: 81 },
      { x: 2, g: 2 },
      { x: 4, g: 1 },
      { x: 3, g: 2 },
      { g: 1 },
      { x: 8, g: 1 },
    ]
    expect(twoGroups(rows, 'x', 'g')).toEqual({
      group1data: [4, 8],
      group2data: [2, 3],
      group1label: '1',
      group2label: '2',
    })
    expect(() => twoGroups(rows.slice(0, 5), 'x', 'g')).toThrow('每组至少')
    expect(() => twoGroups(rows.slice(0, 2), 'x', 'g')).toThrow('两个有效水平')
  })
  it('数值分组与字符分组都保留有效被试，排除缺失值', () => {
    const input = [
      { x: 8, g: 1 },
      { x: 5, g: 2 },
      { x: 3, g: 1 },
      { x: 1 },
      { x: undefined, g: '-' },
    ]
    expect(splitGroups(input, 'x', 'g')).toEqual({ groups: ['1', '2'], data: [[8, 3], [5]] })
  })
  it('等宽分组包含最大值，重复计算聚类保持稳定', () => {
    const data = [1, 2, 3, 10, 11, 12].map((x) => ({ x }))
    const width = calculate(
      [{ name: 'x', subVars: { discrete: { groups: 2, method: '等宽' } } }],
      data,
    )
    expect(width.dataRows.map((row) => row.x_等宽离散)).toEqual([0, 0, 0, 1, 1, 1])
    const cols: Variable[] = [
      { name: 'x', subVars: { discrete: { groups: 2, method: '聚类分析' } } },
    ]
    expect(calculate(cols, data).dataRows.map((row) => row.x_聚类分析离散)).toEqual([
      0, 0, 0, 1, 1, 1,
    ])
    const mixed = [12, undefined, 3, 10, 1, 3, undefined, 2].map((x) => ({ x }))
    const first = calculate(cols, mixed)
    expect(first.dataRows.map((row) => row.x_聚类分析离散)).toEqual([
      1,
      undefined,
      0,
      1,
      0,
      0,
      undefined,
      0,
    ])
    expect(calculate(cols, mixed)).toEqual(first)
  })
  it('描述统计和计算新列基于筛选前的完整数据，引用缺失值时跳过该行', () => {
    const data = [{ x: 1 }, { x: 2 }, { x: 3 }, { x: undefined }]
    const { dataCols, dataRows } = calculate([{ name: 'x' }], data, ':::x::: >= mean(:::x:::)')
    expect(dataRows).toEqual([{ x: 2 }, { x: 3 }])
    expect(dataCols[0]).toMatchObject({ mean: 2, valid: 3, missing: 1 })
    const computed = computeColumn('差', ':::x::: - q2(:::x:::)', dataCols, data, dataRows)
    expect(computed.map((row) => row.差)).toEqual([-1, 0, 1, undefined])
    expect(() => computeColumn('x', '1', dataCols, data, dataRows)).toThrow('已存在')
    expect(() => computeColumn('y', '1 / 0', dataCols, data, dataRows)).toThrow('无效')
  })
})

describe('表达式只接收值和白名单函数', () => {
  it('支持中文字段、条件、逻辑和数学函数', () => {
    const run = compileExpression(
      ':::组别::: == "甲" && :::值::: > 0 ? Math.log10(:::值:::) : -1',
      [{ name: '组别' }, { name: '值' }],
    )
    expect(run({ 组别: '甲', 值: 100 })).toBe(2)
    expect(run({ 组别: '乙', 值: 100 })).toBe(-1)
    expect(run({ 组别: '甲' })).toBeUndefined()
  })
  it('识别带运算符的字段名，保留引号中的变量标记', () => {
    const run = compileExpression('Math.log2(:::A+B:::) + :::A+B::: + ":::说明:::"', [
      { name: 'A+B' },
    ])
    expect(run.columns).toEqual([{ name: 'A+B' }])
    expect(run({ 'A+B': 8 })).toBe('11:::说明:::')
    expect(() => compileExpression('1 + (2', [])).toThrow('语法')
  })
  it('字符串值即使看起来像表达式也只作为文本处理', () => {
    const run = compileExpression(':::文本::: + "!"', [{ name: '文本' }])
    expect(run({ 文本: '" + Math.random() + "' })).toBe('" + Math.random() + "!')
  })
  it.each([
    'window.location',
    'fetch("test")',
    'Math.constructor("1")',
    'Math["log"](2)',
    ':::不存在:::',
    ':::x:::.length',
    'x = 2',
  ])('拒绝 %s', (source) => {
    expect(() => compileExpression(source, [{ name: 'x' }])).toThrow()
  })
})
