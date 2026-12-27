import { readFile } from 'node:fs/promises'

import { it, describe, expect } from 'vite-plus/test'

import { longitudinalDesign, multilevelDesign } from '../src/lib/calculates/mixedDesign'
import { prepareRows } from '../src/lib/calculates/pipeline'
import { profileInput } from '../src/lib/calculates/profileReport'
import { exportSheet, importSheet, ExportTypes, ImportTypes } from '../src/lib/sheet'
import { estimateProfiles } from '../src/lib/statistics/profiles'

async function readExample(name: string) {
  const file = await readFile(new URL('../public/' + name + '.csv', import.meta.url))
  return prepareRows(await importSheet(Uint8Array.from(file).buffer, ImportTypes.CSV)).data
}
it('内置示例通过实际 CSV 导入后可按手册复现追踪、多层和剖面示例', async () => {
  expect(await readExample('demo')).toHaveLength(85)
  const mixed = await readExample('mixed')
  expect(mixed).toHaveLength(169)
  const design = longitudinalDesign(mixed, {
    subject: '被试',
    time: '时间',
    group: '组别',
    y: '表现',
    controls: ['投入'],
    reference: '对照组',
  })
  expect(design.counts).toHaveLength(36)
  expect(design.trajectory.grid).toEqual([0, 1, 2, 3, 4])
  expect(
    multilevelDesign(mixed, {
      y: '表现',
      cluster: '被试',
      within: ['投入'],
      between: ['基础'],
      moderator: '基础',
      interaction: '投入',
    }).terms,
  ).toHaveLength(4)
  const profiles = await readExample('profiles')
  expect(profiles).toHaveLength(180)
  const fit = estimateProfiles(
    profileInput(profiles, {
      variables: ['动机', '效能'],
      scale: 'raw',
      variance: 'equal',
      starts: 12,
      seed: 80,
      maxClasses: 2,
    }),
  )
  expect(fit.chosen.k).toBe(2)
  expect(fit.candidates[1].ll).toBeCloseTo(-515.66203, 4)
})

const rows = [
  { 分组: '甲', 分数: 1 },
  { 分组: '乙', 分数: 2.5 },
  { 分组: '甲', 分数: -3 },
]
const bytes = (s: string) => new TextEncoder().encode(s).buffer

describe('表格适配器', () => {
  it.each(Object.values(ExportTypes))('%s 导出后可以读回中文和小数', async (type) => {
    const file = await exportSheet(rows, type, '问卷/分数')
    expect(prepareRows(await importSheet(file.buffer, type)).data).toEqual(rows)
  })
  it('保留分隔符、换行和日期文本，空单元格标为缺失', async () => {
    const file = bytes('日期\t分组\t值\n2025/01/01\t"甲\n组"\t3\n2025/01/02\t乙\t\n')
    const data = prepareRows(await importSheet(file, ImportTypes.TXT)).data
    expect(data).toEqual([
      { 日期: '2025/01/01', 分组: '甲\n组', 值: 3 },
      { 日期: '2025/01/02', 分组: '乙', 值: undefined },
    ])
  })
  it('拒绝非记录类型的 JSON', async () => {
    await expect(importSheet(bytes('[{"a":1},null]'), ImportTypes.JSON)).rejects.toThrow('JSON')
  })
  it('示例数据包含 85 行 33 个字段', async () => {
    const raw = await readFile('public/demo.csv')
    const { data, cols } = prepareRows(
      await importSheet(Uint8Array.from(raw).buffer, ImportTypes.CSV),
    )
    expect(data).toHaveLength(85)
    expect(cols).toHaveLength(33)
    expect(data[0]).toMatchObject({ RcnNormCR: 0.4697, date: '2024/5/17 14:24:59' })
  })
  // 由 pyreadstat、PyArrow 和 xlwt 分别写出，测试与独立实现的兼容性
  it.each([
    ['sample.dta', ImportTypes.DTA],
    ['sample.parquet', ImportTypes.PARQUET],
    ['sample.sav', ImportTypes.SAV],
    ['uncompressed.sav', ImportTypes.SAV],
    ['sample.xls', ImportTypes.XLS],
  ] as const)('导入 %s，保留缺失值', async (filename, type) => {
    const raw = await readFile('tests/fixtures/' + filename)
    const { data } = prepareRows(await importSheet(Uint8Array.from(raw).buffer, type))
    expect(data).toEqual([
      { score: 1, group: 'A' },
      { score: 2.5, group: 'B' },
      { score: -3, group: 'A' },
      { score: undefined, group: 'B' },
    ])
  })
})
