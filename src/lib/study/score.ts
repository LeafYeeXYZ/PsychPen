import type { DataRow, Variable } from '../../types'
import { missingRule } from './fields'

export interface ScaleRule {
  name: string
  items: string[]
  reverse: string[]
  lower: number
  upper: number
  minimum: number
  aggregate: 'sum' | 'mean'
  missing: (string | number)[]
  itemMissing?: Pick<Variable, 'name' | 'missingValues' | 'missingRange'>[]
  duration?: string
  minTime?: number
  maxTime?: number
}
export function scoreNames(rule: ScaleRule) {
  return [rule.name, ...rule.items.map((n) => rule.name + '_' + n), rule.name + '_核查']
}
export function describeRule(rule: ScaleRule, detailed = false) {
  return (
    rule.name +
    ' · ' +
    rule.items.join('、') +
    ' · ' +
    rule.lower +
    ' 至 ' +
    rule.upper +
    ' 分 · ' +
    (rule.reverse.length ? '反向 ' + rule.reverse.join('、') : '均正向') +
    ' · 至少 ' +
    rule.minimum +
    ' 题有效 · ' +
    (rule.aggregate === 'mean' ? '均分' : '合计') +
    (rule.missing.length ? ' · 缺失 ' + rule.missing.join('、') : '') +
    (detailed && rule.itemMissing?.length
      ? ' · 逐题缺失 ' +
        rule.itemMissing
          .map(
            (c) =>
              c.name +
              '（' +
              [c.missingValues?.join('、'), c.missingRange?.join(' 至 ')]
                .filter(Boolean)
                .join('、') +
              '）',
          )
          .join('、')
      : '') +
    (rule.duration
      ? ' · ' + rule.duration + ' ' + (rule.minTime ?? '不限') + ' 至 ' + (rule.maxTime ?? '不限')
      : '')
  )
}

export function checkReverse(names: string[], cols: Variable[]) {
  if (new Set(names).size !== names.length) throw new Error('反向题重复，请只勾选一次')
  const set = new Set(names)
  const found = cols.find((c) => set.has(c.name) && (c.scored?.reversed || c.reversed))
  if (found) throw new Error(found.name + ' 已反向计分，不能重复反向')
}
export function reverseFormula(expression: string) {
  return /^\s*[+-]?(?:\d+(?:\.\d+)?\s*\+\s*)?\d+(?:\.\d+)?\s*-\s*:::[\s\S]+:::\s*$/.test(expression)
}

export function captureRule(rule: ScaleRule, cols: Variable[]): ScaleRule {
  const use = new Set([...rule.items, rule.duration])
  const itemMissing = cols
    .filter((c) => use.has(c.name) && (c.missingRange || c.missingValues?.length))
    .map(({ name, missingValues, missingRange }) => ({ name, missingValues, missingRange }))
  return { ...rule, itemMissing }
}
export function scorer(cols: Variable[], rule: ScaleRule) {
  const { items, reverse, minimum, lower, upper, missing, name, duration, minTime, maxTime } = rule
  if (!name.trim() || name.trim() !== name) throw new Error('请填写计分列名，首尾不能留空格')
  if (!items.length || new Set(items).size !== items.length) throw new Error('请选择不重复的题目')
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower >= upper)
    throw new Error('请核对量程上下界')
  if (!Number.isInteger(minimum) || minimum < 1 || minimum > items.length)
    throw new Error('最低有效题数须在 1 与题目数之间')
  if (reverse.some((n) => !items.includes(n))) throw new Error('反向题必须在所选题目中')
  const lookup = new Map(cols.map((v) => [v.name, v]))
  checkReverse(reverse, cols)
  const reversed = new Set(reverse)
  const fixed = new Map(rule.itemMissing?.map((c) => [c.name, c]))
  if (
    fixed.size !== (rule.itemMissing?.length ?? 0) ||
    [...fixed.keys()].some((n) => !items.includes(n) && n !== duration)
  )
    throw new Error('逐题缺失设置重复或与所选题目不符')
  const codes = (n: string) => (rule.itemMissing ? (fixed.get(n) ?? {}) : (lookup.get(n) ?? {}))
  const sources = items.map((n) => {
    const col = lookup.get(n)
    if (!col || col.derived || col.scored?.scale === name)
      throw new Error(n + ' 无法作为本量表的源题，请核对列名')
    return { col, back: reversed.has(n) }
  })
  if (duration) {
    if (
      !lookup.has(duration) ||
      lookup.get(duration)?.derived ||
      items.includes(duration) ||
      duration === name
    )
      throw new Error('请指定独立的作答时长源变量')
    if ((minTime ?? 0) < 0 || (maxTime ?? 0) < 0 || (minTime ?? 0) > (maxTime ?? Infinity))
      throw new Error('请核对时长阈值')
  }
  return (row: DataRow) => {
    const gaps: string[] = [],
      invalid: string[] = [],
      notes: string[] = [],
      values: (number | undefined)[] = []
    let count = 0,
      sum = 0,
      first: number | undefined,
      straight = true
    for (const { col, back } of sources) {
      const raw = Object.hasOwn(row, col.name) ? row[col.name] : undefined
      if (missingRule(raw, codes(col.name)) || missing.some((v) => raw == v)) {
        gaps.push(col.name)
        values.push(undefined)
        continue
      }
      if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < lower || raw > upper) {
        invalid.push(col.name)
        values.push(undefined)
        continue
      }
      first ??= raw
      if (raw !== first) straight = false
      const x = back ? lower + (upper - raw) : raw
      values.push(x)
      sum += x
      count++
    }
    if (invalid.length) notes.push('越界或非数值，待核查 ' + invalid.join('、'))
    if (gaps.length) notes.push('缺失 ' + gaps.join('、'))
    if (count < minimum) notes.push('有效题不足')
    if (straight && count >= 3 && count === items.length) notes.push('可能直线作答')
    if (duration) {
      const time = row[duration]
      if (typeof time !== 'number' || missingRule(time, codes(duration)))
        notes.push('时长缺失或无效')
      else if (time < (minTime ?? 0) || time > (maxTime ?? Infinity)) notes.push('时长超出设置范围')
    }
    const score =
      count >= minimum && !invalid.length
        ? rule.aggregate === 'mean'
          ? sum / count
          : sum
        : undefined
    if (score !== undefined && !Number.isFinite(score)) throw new Error('计分值超出数值范围')
    return { score, count, values, gaps, invalid, notes }
  }
}

export function addScale(data: DataRow[], cols: Variable[], rule: ScaleRule) {
  const evaluate = scorer(cols, rule)
  const names = scoreNames(rule)
  const existing = new Set(cols.map((c) => c.name))
  const conflict = names.find((n) => existing.has(n))
  if (conflict || new Set(names).size !== names.length)
    throw new Error((conflict ?? rule.name) + ' 与已有列或核查列重名，请修改计分列名')
  const generated = names.map((name, i) => ({
    name,
    scored: {
      scale: rule.name,
      original: rule.items[i - 1],
      reversed: rule.reverse.includes(rule.items[i - 1]),
    },
  }))
  const output = data.map((row) => {
    const { values, score, notes } = evaluate(row)
    const added = [score, ...values, notes.join('，') || '正常']
    return { ...Object.fromEntries(names.map((n, i) => [n, added[i]])), ...row }
  })
  return { data: output, columns: [...generated, ...cols.filter((c) => !c.derived)] }
}
