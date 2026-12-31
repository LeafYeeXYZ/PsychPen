import { readFile } from 'node:fs/promises'

import { expect, it, describe, beforeEach } from 'vite-plus/test'

import { remember, rerun } from '../src/hooks/records'
import { useData } from '../src/hooks/useData'
import { STATISTICS_SUB_PAGES_LABELS as methods } from '../src/hooks/useNav'
import { prepareRows, calculate } from '../src/lib/calculates/pipeline'
import { isCurrent } from '../src/lib/records/archive'
import { validateForm } from '../src/lib/records/parameters'
import { materialize } from '../src/lib/records/recipe'
import { readSteps, writeSteps } from '../src/lib/records/transfer'
import { parseSheet } from '../src/lib/sheet'
import { labelsFor, validateFields } from '../src/lib/study/fields'
import { alignPosterior } from '../src/lib/study/posterior'
import { captureRule, describeRule, scorer, addScale, type ScaleRule } from '../src/lib/study/score'
import { observations, reshape, wavesReport, type WideStep } from '../src/lib/study/waves'
import { uiText } from '../src/lib/uiText'

const data = useData.getState
const original = prepareRows([
  { 被试: 'A', 组别: '甲', 时点: 0, Q1: 4, Q2: 2, Q3: 4, Q4: 4 },
  { 被试: 'A', 组别: '甲', 时点: 1, Q1: 4, Q2: 2, Q3: 4 },
  { 被试: 'B', 组别: '乙', 时点: 0, Q1: 3, Q2: -99, Q3: 4, Q4: 2 },
  { 被试: 'B', 组别: '乙', 时点: 1, Q1: 3, Q2: 2, Q3: 4, Q4: 6 },
  { 被试: 'C', 组别: '乙', 时点: 0, Q1: 2, Q2: 4, Q3: -99 },
  { 被试: 'D', 组别: '甲', 时点: 0, Q1: 1, Q2: 4, Q3: 2, Q4: 3 },
  { 被试: 'D', 组别: '甲', 时点: 0, Q1: 5, Q2: 4, Q3: 2, Q4: 3 },
  { 被试: 'C', 组别: '乙', 时点: 1, Q1: 2, Q2: 3, Q3: 2, Q4: 3 },
])
const rule: ScaleRule = {
  name: '量表分',
  items: ['Q1', 'Q2', 'Q3', 'Q4'],
  reverse: ['Q2'],
  lower: 1,
  upper: 5,
  minimum: 3,
  missing: [-99],
  aggregate: 'mean',
}
const wide: WideStep = {
  kind: 'wide',
  id: '被试',
  time: '时点',
  policy: 'hold',
  filter: '',
  seed: 2026,
}
const signal = () => new AbortController().signal
function preview(minimum: number) {
  const computed = addScale(original.data, original.cols, { ...rule, minimum })
  const { rows } = observations(computed.data, computed.columns)
  return {
    scores: rows.map((o) => o.row.量表分),
    info: wavesReport(rows, '被试', '时点', '组别', '量表分', 'hold'),
  }
}
describe('量表计分和追踪', () => {
  it('缺失不反向，越界挂起，重复观测暂缓后核对样本', () => {
    const { scores, info } = preview(3)
    expect(scores).toEqual([4, 4, 3, undefined, undefined, 2, 3, 2.5])
    expect(scores.filter((x) => x !== undefined)).toHaveLength(6)
    expect(info).toMatchObject({
      usable: 4,
      people: 3,
      complete: 1,
      duplicates: [{ person: 'D', wave: 0, indices: [6, 7] }],
      changed: [],
    })
    expect(info.summary).toEqual([
      { wave: 0, n: 2, lost: 0, added: 0 },
      { wave: 1, n: 2, lost: 1, added: 1 },
    ])
    const second = preview(4)
    expect(second.scores.filter((x) => x !== undefined)).toHaveLength(4)
    expect(second.info).toMatchObject({ usable: 2, people: 2, complete: 0 })
  })
  it('合计按有效题计分，显式直线与时长提示不自动删行', () => {
    const c = scorer([...original.cols, { name: '耗时' }], {
      ...rule,
      aggregate: 'sum',
      duration: '耗时',
      minTime: 30,
      maxTime: 180,
    })
    expect(c({ ...original.data[2], 耗时: 45 })).toMatchObject({
      score: 9,
      count: 3,
      values: [3, undefined, 4, 2],
    })
    expect(c({ Q1: 1, Q2: 1, Q3: 1, Q4: 1, 耗时: 15 })).toMatchObject({
      score: 8,
      notes: ['可能直线作答', '时长超出设置范围'],
    })
    expect(c(original.data[3]).invalid).toEqual(['Q4'])
    expect(c(original.data[4]).notes).toContain('有效题不足')
  })
  it('检查量程、题目去重与二次反向', () => {
    expect(() => validateFields([{ name: 'Q1', lower: 2, upper: 1 }])).toThrow('上下界')
    for (const broken of [
      { minimum: 5 },
      { lower: 6 },
      { items: ['Q1', 'Q1'] },
      { reverse: ['Q2', 'Q2'] },
      { reverse: ['x'] },
    ])
      expect(() => scorer(original.cols, { ...rule, ...broken })).toThrow()
    expect(() => scorer(original.cols, { ...rule, duration: 'Q1' })).toThrow('独立')
    expect(() => scorer(original.cols, { ...rule, itemMissing: [{ name: 'Q8' }] })).toThrow(
      '逐题缺失',
    )
    const computed = addScale(original.data, original.cols, rule)
    const cols = calculate(computed.columns, computed.data).dataCols
    expect(() =>
      validateForm(
        methods.ITEM_ANALYSIS,
        { variables: ['量表分_Q1', '量表分_Q2'], reverse: ['量表分_Q2'], lower: 1, upper: 5 },
        cols,
      ),
    ).toThrow('重复反向')
    expect(() => addScale(computed.data, cols, rule)).toThrow('重名')
  })
  it('被试键冲突处理、缺失键、跨时点换组及宽长往返', () => {
    const { data: source, cols } = original
    expect(() => reshape(source, cols, { ...wide, policy: 'ask' })).toThrow('处理方式')
    const first = reshape(source, cols, { ...wide, policy: 'first' })
    const last = reshape(source, cols, { ...wide, policy: 'last' })
    expect(first.data.find((r) => r.被试 === 'D')?.['Q1@0']).toBe(1)
    expect(last.data.find((r) => r.被试 === 'D')?.['Q1@0']).toBe(5)
    const pivot = reshape(source, cols, wide)
    expect(pivot.data).toHaveLength(3)
    if (!pivot.inverse) throw new Error('无法还原')
    const mapping = pivot.inverse
    const broken = pivot.data.map((r, i) => (i === 0 ? { ...r, '源行号@0': undefined } : r))
    expect(() => reshape(broken, pivot.columns, mapping)).toThrow('源行号')
    const long = reshape(pivot.data.toReversed(), pivot.columns, pivot.inverse)
    expect(long.data.map((r) => r.源行号)).toEqual([1, 2, 3, 4, 5, 8])
    for (const row of long.data) expect(row).toMatchObject(source[Number(row.源行号) - 1])
    const check = wavesReport(
      observations(
        [
          { id: 'A', t: 0, g: 1 },
          { id: 'A', t: 1, g: 2 },
          { id: 'B', g: 2 },
        ],
        ['id', 't', 'g'].map((name) => ({ name })),
      ).rows,
      'id',
      't',
      'g',
    )
    expect(check).toMatchObject({ changed: ['A'], missing: [3] })
  })
  it('手动宽转长与筛选后的行号保持对应，阻止误用重复 ID', () => {
    const table = prepareRows([
      { id: '001', a: 1, b: 3 },
      { id: '002', a: 4, b: 6 },
    ])
    const long = {
      kind: 'long' as const,
      id: 'id',
      time: 'time',
      filter: ':::a::: > 2',
      seed: 4,
      waves: ['前', '后'],
      series: [{ name: '分', columns: ['a', 'b'] }],
    }
    expect(reshape(table.data, table.cols, long).data).toEqual([
      { id: '002', time: '前', 分: 4, 源行号: 2 },
      { id: '002', time: '后', 分: 6, 源行号: 2 },
    ])
    expect(() => reshape([...table.data, table.data[1]], table.cols, long)).toThrow('唯一')
    expect(() =>
      reshape(table.data, table.cols, { ...long, series: [{ name: '分', columns: ['a', 'a'] }] }),
    ).toThrow('重复')
  })
})
describe('与数据修订和分析记录联动', () => {
  beforeEach(async () => {
    useData.setState({ temporary: true })
    await data().setData(original.data)
  })
  it('修订量表后可同时复算旧计分、当前计分，原始作答和历史不丢失', async () => {
    await data().applyScale(rule)
    remember(
      {
        method: methods.DESCRIPTION,
        values: { type: 'peer', variables: ['量表分'], statistic: ['mean'] },
        report: '首次结果',
      },
      'manual',
      signal(),
    )
    const old = data().records[0]
    expect(old.complete).toBe(6)
    await data().applyScale({ ...rule, minimum: 4 }, true)
    expect(isCurrent(old, data().study)).toBe(false)
    expect((await rerun(old, false, signal(), old)).complete).toBe(4)
    await data().convert(wide)
    const first = await rerun(old, true, signal(), old)
    expect(first.complete).toBe(6)
    expect(data().data).toHaveLength(3)
    const inv = data().study?.inverse
    if (!inv) throw new Error('未保存还原映射')
    await data().convert(inv)
    expect(data().data).toHaveLength(6)
    remember(
      {
        method: methods.DESCRIPTION,
        values: { type: 'peer', variables: ['量表分'], statistic: ['mean'] },
        report: '重排',
      },
      'manual',
      signal(),
    )
    const entry = data().records[0]
    const [plan] = readSteps(writeSteps([entry]), entry.recipe.source)
    expect(materialize(original.data, plan.recipe).dataRows).toEqual(data().dataRows)
    await data().restoreSource()
    expect(data().data).toEqual(original.data)
    expect(data().base).toBeNull()
    expect((await rerun(plan, true, signal())).complete).toBe(2)
  })
  it('计分读取原始答卷与已确认的缺失设置，不采用插值', async () => {
    await data().updateData(
      data().dataCols.map((c) =>
        c.name === 'Q2' ? { ...c, missingValues: [-99], missingMethod: '均值插值' } : c,
      ),
    )
    const chosen = captureRule({ ...rule, missing: [] }, data().dataCols)
    expect(describeRule(chosen, true)).toContain('逐题缺失 Q2（-99）')
    await data().applyScale(chosen)
    expect(data().dataRows[2].Q2).toBeTypeOf('number')
    expect(data().dataRows[2].量表分_Q2).toBeUndefined()
    expect(data().dataRows[2].量表分).toBe(3)
    expect(data().data?.[2].Q2).toBe(-99)
  })
})
it('SAV 数字与文本值标签、数值缺失区间和用户缺失码确认后才生效', async () => {
  const { rows, fields } = await parseSheet(
    Uint8Array.from(await readFile('tests/fixtures/labels.sav')).buffer,
    'sav',
  )
  expect(fields).toMatchObject([
    {
      name: 'score',
      label: '测试分数',
      codes: [99],
      range: [-9, -2],
      values: [
        [1, '起始分数'],
        [2.5, '两分半'],
      ],
    },
    {
      name: 'group',
      label: '组别',
      codes: ['B'],
      values: [
        ['A', '对照'],
        ['B', '干预'],
      ],
    },
  ])
  expect(labelsFor(fields?.[1]).size).toBe(0)
  expect(labelsFor({ ...fields?.[1], name: 'group', showLabels: true }).get('B')).toBe('干预')
  const { data: source, cols } = prepareRows(rows)
  expect(source[2].score).toBe(-3)
  const applied = calculate(
    cols.map((c, i) => ({
      ...c,
      missingValues: fields?.[i].codes,
      missingRange: fields?.[i].range,
    })),
    source,
  )
  expect(applied.dataRows.map((r) => r.score)).toEqual([1, 2.5, undefined, undefined])
  expect(applied.dataRows.map((r) => r.group)).toEqual(['A', undefined, 'A', undefined])
  expect(source[1].group).toBe('B')
})

it('后验按完整数据的唯一 ID 对齐，跳过筛选和缺失，拒绝重复或无效标识', () => {
  const all = [{ id: '001' }, { id: '002' }, { id: '003' }, { id: '004' }]
  const filtered = [all[1], all[2], all[3]]
  const table =
    '筛选后行号,最可能类别,类别 1 后验概率,类别 2 后验概率\r\n1,2,0.2,0.8\r\n3,1,0.9,0.1'
  const id = { name: 'id' }
  const joined = alignPosterior(table, all, filtered, id)
  expect(joined.count).toBe(2)
  expect(joined.rowAt(0).最可能类别).toBeUndefined()
  expect(joined.rowAt(1)).toMatchObject({ id: '002', 筛选后行号: 1, 最可能类别: 2 })
  expect(joined.rowAt(2).最可能类别).toBeUndefined()
  expect(joined.rowAt(3)).toMatchObject({ id: '004', 筛选后行号: 3, 最可能类别: 1 })
  expect(() => alignPosterior(table, [...all, all[0]], filtered, id)).toThrow('重复')
  expect(() => alignPosterior(table, [...all, {}], filtered, id)).toThrow('缺失')
  expect(() => alignPosterior(table, all, filtered, { ...id, missingValues: ['001'] })).toThrow(
    '缺失',
  )
  expect(() => alignPosterior(table.replace('0.8', '0.2'), all, filtered, id)).toThrow('异常')
  expect(() => alignPosterior(table, all, filtered.slice(1), id)).toThrow('异常')
})
it('动态提示去掉段末标点，保留段内断句和数值精度', () => {
  expect(uiText('当前设置有误。请重试。')).toBe('当前设置有误。请重试')
  expect(uiText('加载模型…')).toBe('加载模型')
  expect(uiText('建议设置为 0.05')).toBe('建议设置为 0.05')
})
