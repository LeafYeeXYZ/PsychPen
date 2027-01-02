import { readSheet, writeSheet } from 'psychpen/sheet'
import { afterEach, expect, it } from 'vite-plus/test'

import { useData } from '../src/hooks/useData'
import { calculate } from '../src/lib/calculates/pipeline'
import { setLanguage } from '../src/lib/locale'
import { combine, type Batch } from '../src/lib/sheet/combine'
import { loadRows } from '../src/lib/sheet/load'
import type { DataRow } from '../src/types'

afterEach(() => setLanguage('zh'))

async function csv(name: string, content: string): Promise<Batch> {
  return { name, ...(await loadRows(new File([content], name))) }
}

it('左连接保留顺序、前导零和未匹配行，两端重复、漏配和重名列均可核查', async () => {
  const current = await csv('a.csv', 'id,x,x_2\n01,1,8\n2,2,7\n01,3,6\n,4,5\n3,5,4')
  current.cols.unshift({ name: 'x_3', derived: true })
  current.fields = [{ name: 'id', role: '被试 ID' }]
  const incoming = await csv('b.csv', 'subject,x,x_4\n2,20,2\n1,10,1\n01,30,3')
  incoming.fields = [
    { name: 'subject', label: 'key' },
    { name: 'x', label: 'age', values: [[30, 'A']] },
  ]
  const original = structuredClone([current, incoming])
  const { sheet, summary, notes } = combine({
    kind: 'merge',
    current,
    incoming,
    left: 'id',
    right: 'subject',
  })
  expect(sheet.cols.map((c) => c.name)).toEqual(['id', 'x', 'x_2', 'x_5', 'x_4'])
  expect(sheet.rows.map((r) => [r.id, r.x, r.x_5])).toEqual([
    ['01', 1, 30],
    [2, 2, 20],
    ['01', 3, 30],
    [undefined, 4, undefined],
    [3, 5, undefined],
  ])
  expect(sheet.fields).toEqual([
    { name: 'id', role: '被试 ID' },
    { name: 'x_5', label: 'age', values: [[30, 'A']] },
  ])
  expect(summary).toContain('匹配 3 行，当前表未匹配 2 行，新表未使用 1 行')
  expect(notes.join(' ')).toMatch(/缺失.+重复 ID.+01.+x → x_5/)
  expect([current, incoming]).toEqual(original)
})

it('带前导零的缺失码只排除相同文本，筛选与 ID 合并保持一致', async () => {
  const current = await csv('a.csv', 'id,x\n001,5\n1,1\n2,2')
  const incoming = await csv('b.csv', 'id,y\n1,100\n2,200')
  current.cols[0].missingValues = ['001']
  expect(calculate(current.cols, current.rows).dataRows.map((r) => r.id)).toEqual([undefined, 1, 2])
  const { sheet } = combine({ kind: 'merge', current, incoming, left: 'id', right: 'id' })
  expect(sheet.rows.map((r) => r.y)).toEqual([undefined, 100, 200])
  current.cols[0].missingValues = [1]
  expect(calculate(current.cols, current.rows).dataRows.map((r) => r.id)).toEqual([
    '001',
    undefined,
    2,
  ])
})

it('拒绝缺失或重复的新表 ID、完全未匹配和没有新增列的合并', async () => {
  const current = await csv('a.csv', 'id,x\n1,3\n2,4')
  const attempt = async (text: string) =>
    combine({ kind: 'merge', current, incoming: await csv('b.csv', text), left: 'id', right: 'id' })
  await expect(attempt('id,t\n1,1\n,2\n1,3')).rejects.toThrow(/缺失 1 行，重复 ID 1 个/)
  await expect(attempt('id,t\n01,1')).rejects.toThrow('没有匹配')
  await expect(attempt('id\n1')).rejects.toThrow('只有 ID 列')
  current.cols[0].missingValues = [1]
  await expect(attempt('id,t\n1,1')).rejects.toThrow('没有匹配')
  current.cols[0].missingValues = undefined
  current.fields = [{ name: 'id', codes: [1] }]
  await expect(attempt('id,t\n1,1')).resolves.toMatchObject({
    sheet: { rows: [{ id: 1, t: 1 }, { id: 2 }] },
  })
})

it('多批次按列名追加，追溯文件和冲突，保留异构列、缺失行及第一份列设置', async () => {
  const first = await csv('a.csv', 'ID,x,来源文件\n1,10,raw')
  const second = await csv('b.csv', 'y,ID,x\n20,1,other')
  const third = await csv('b.csv', 'y,ID\n30,3\n40,')
  first.fields = [{ name: 'x', label: 'first' }]
  second.fields = [
    { name: 'x', label: 'second' },
    { name: 'y', codes: [-1] },
  ]
  const batches = [first, second, third]
  const original = structuredClone(batches)
  const { sheet, notes } = combine({ kind: 'append', batches, id: 'ID', source: true })
  expect(sheet.cols.map((c) => c.name)).toEqual(['来源文件_2', 'ID', 'x', '来源文件', 'y'])
  expect(sheet.rows.map((r) => [r['来源文件_2'], r.ID, r.x, r.y])).toEqual([
    ['a.csv', 1, 10, undefined],
    ['b.csv', 1, 'other', 20],
    ['b.csv_2', 3, undefined, 30],
    ['b.csv_2', undefined, undefined, 40],
  ])
  expect(sheet.fields).toEqual([
    { name: 'x', label: 'first' },
    { name: 'y', codes: [-1] },
  ])
  expect(notes.join(' ')).toMatch(/缺失 1 行，重复 ID 1 个.+缺少.+混合.+元数据.+文件名重复/)
  expect(batches).toEqual(original)
  first.cols.unshift({ name: 'y', derived: true })
  expect(() => combine({ kind: 'append', batches, id: '', source: false })).toThrow('子变量重名')
})

it('追加按合并后生效的缺失码检查 ID，首表缺列时仍可检查后续文件', async () => {
  const first = await csv('one.csv', 'id,x\n-99,1')
  first.cols[0].missingValues = [-99]
  const second = await csv('two.csv', 'subject,id\n001,-99\n001,-99')
  const preview = (id: string) =>
    combine({ kind: 'append', batches: [first, second], id, source: false })
  expect(preview('id').notes[0]).toContain('缺失 3 行，重复 ID 0 个')
  expect(preview('subject').notes[0]).toContain('缺失 1 行，重复 ID 1 个')
})

it('稀疏行导出保留全表头，同名对象属性没有真实值时保持缺失', async () => {
  setLanguage('en')
  const first = await csv('a.csv', 'id\n1\n2')
  const other = await csv('b.csv', 'id,toString,__proto__,empty\n3,4,5,')
  const { sheet, notes } = combine({
    kind: 'append',
    batches: [first, other],
    id: 'id',
    source: false,
  })
  expect(notes.join(' ')).not.toMatch(/\p{Script=Han}/u)
  const { dataCols } = calculate(sheet.cols, sheet.rows)
  expect(dataCols.map((c) => c.valid)).toEqual([3, 1, 1, 0])
  expect(Object.keys(sheet.rows[0])).toEqual(['id', 'toString', '__proto__', 'empty'])
  const encoded = await writeSheet(sheet.rows, 'csv', 'combined')
  const exported = await readSheet(new File([encoded], 'combined.csv'), 'csv')
  expect(exported.cols).toEqual(sheet.cols)
  expect(exported.rows[2]['__proto__']).toBe(5)
})

it('预览、版本过期与应用失败不改变工作区，应用重算设置与筛选，保留历史报告', async () => {
  const state = useData.getState
  useData.setState({ temporary: true })
  await state().setData([{ x: 1 }, { x: 2 }, { x: 3 }])
  await state().updateData(
    [{ name: 'x', subVars: { center: true }, missingValues: [-1] }],
    [{ name: 'x', label: 'RT' }],
  )
  await state().addNewVar('double', ':::x::: * 2')
  await state().setFilterExpression(':::x::: > 1', 59)
  const study = state().study
  if (!study) throw new Error('未加载数据')
  state().setReport([
    {
      id: 'test',
      study: study.id,
      revision: study.revision,
      method: 'DESCRIPTION',
      values: { variables: ['x'] },
      columns: ['x'],
      report: 'Mean = 2.5',
      inputRows: 2,
    },
  ])
  const before = state()
  function preview(rows: DataRow[]) {
    if (!before.data) throw new Error('未加载数据')
    return combine({
      kind: 'append',
      id: '',
      source: false,
      batches: [
        { name: 'a', rows: before.data, cols: before.dataCols, fields: before.study?.fields },
        { name: 'b', rows, cols: [{ name: 'x' }] },
      ],
    }).sheet
  }
  const result = preview([{ x: 6 }, { x: -1 }])
  expect(state()).toBe(before)
  await expect(state().applyCombination(result, before.revision - 1)).rejects.toThrow('已变更')
  await expect(state().applyCombination(preview([{ x: 'bad' }]), before.revision)).rejects.toThrow(
    '中心化',
  )
  expect(state()).toBe(before)
  await state().applyCombination(result, before.revision)
  const applied = state()
  expect(applied.report).toBe(before.report)
  expect(applied.reportDirty).toBe(true)
  expect(applied.study?.fields).toEqual(study.fields)
  expect(applied.study?.recipe).toMatchObject({
    source: { names: ['double', 'x'], rows: 5 },
    seed: 59,
    filter: ':::x::: > 1',
  })
  expect(applied.dataRows.map((r) => [r.x, r.double, r['x_中心化']])).toEqual([
    [2, 4, -1],
    [3, 6, 0],
    [6, undefined, 3],
  ])
  await state().restoreSource()
  expect(state().data?.map((r) => r.x)).toEqual([1, 2, 3, 6, -1])
})
