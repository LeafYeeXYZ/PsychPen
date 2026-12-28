import type { DataRow, Variable } from '../../types'
import { translators, tx, type Translate } from '../locale'
import { missingRule } from './fields'

export interface ScaleRule {
  english?: boolean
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
function scoreNames(rule: ScaleRule) {
  return [
    rule.name,
    ...rule.items.map((n) => rule.name + '_' + n),
    rule.name + (rule.english ? '_check' : '_核查'),
  ]
}
export function describeRule(rule: ScaleRule, detailed = false) {
  return tx(
    '{0} · {1} · {2} 至 {3} 分 · {4} · 至少 {5} 题有效 · {6}{7}{8}{9}',
    '{0} · {1} · {2}–{3} points · {4} · At least {5} valid items · {6}{7}{8}{9}',
    rule.name,
    rule.items.join(tx('、', ', ')),
    rule.lower,
    rule.upper,
    rule.reverse.length
      ? tx('反向 {0}', 'Reversed: {0}', rule.reverse.join(tx('、', ', ')))
      : tx('均正向', 'All forward'),
    rule.minimum,
    rule.aggregate === 'mean' ? tx('均分', 'Mean') : tx('合计', 'Sum'),
    rule.missing.length
      ? tx(' · 缺失 {0}', ' · Missing codes: {0}', rule.missing.join(tx('、', ', ')))
      : '',
    detailed && rule.itemMissing?.length
      ? tx(
          ' · 逐题缺失 {0}',
          ' · Item-specific codes: {0}',
          rule.itemMissing
            .map((c) =>
              tx(
                '{0}（{1}）',
                '{0} ({1})',
                c.name,
                [c.missingValues?.join(tx('、', ', ')), c.missingRange?.join(tx(' 至 ', ' to '))]
                  .filter(Boolean)
                  .join(tx('、', ', ')),
              ),
            )
            .join(tx('、', ', ')),
        )
      : '',
    rule.duration
      ? tx(
          ' · {0} {1} 至 {2}',
          ' · {0} from {1} to {2}',
          rule.duration,
          rule.minTime ?? tx('不限', 'unbounded'),
          rule.maxTime ?? tx('不限', 'unbounded'),
        )
      : '',
  )
}

export function checkReverse(names: string[], cols: Variable[]) {
  if (new Set(names).size !== names.length)
    throw new Error(tx('反向题重复，请只勾选一次', 'Select each reverse-keyed item once.'))
  const set = new Set(names)
  const found = cols.find((c) => set.has(c.name) && (c.scored?.reversed || c.reversed))
  if (found)
    throw new Error(
      tx(
        '{0} 已反向计分，请取消重复反向',
        '{0} is already reverse-scored. Clear its reverse option.',
        found.name,
      ),
    )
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
export function scorer(cols: Variable[], rule: ScaleRule, message: Translate = tx) {
  const { items, reverse, minimum, lower, upper, missing, name, duration, minTime, maxTime } = rule
  if (!name.trim() || name.trim() !== name)
    throw new Error(
      tx(
        '请填写计分列名并去除首尾空格',
        'Enter a score column name without leading or trailing spaces.',
      ),
    )
  if (!items.length || new Set(items).size !== items.length)
    throw new Error(tx('请选择不重复的题目', 'Select distinct items.'))
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower >= upper)
    throw new Error(tx('请核对量程上下界', 'Check the scale bounds.'))
  if (!Number.isInteger(minimum) || minimum < 1 || minimum > items.length)
    throw new Error(
      tx(
        '最低有效题数须在 1 与题目数之间',
        'Set the minimum valid count between 1 and the number of items.',
      ),
    )
  if (reverse.some((n) => !items.includes(n)))
    throw new Error(
      tx('反向题必须在所选题目中', 'Select reverse-keyed items from the chosen items.'),
    )
  const lookup = new Map(cols.map((v) => [v.name, v]))
  checkReverse(reverse, cols)
  const reversed = new Set(reverse)
  const fixed = new Map(rule.itemMissing?.map((c) => [c.name, c]))
  if (
    fixed.size !== (rule.itemMissing?.length ?? 0) ||
    [...fixed.keys()].some((n) => !items.includes(n) && n !== duration)
  )
    throw new Error(
      tx(
        '逐题缺失设置重复或与所选题目不符',
        'Check item-specific missing codes for duplicate or unselected items.',
      ),
    )
  const codes = (n: string) => (rule.itemMissing ? (fixed.get(n) ?? {}) : (lookup.get(n) ?? {}))
  const sources = items.map((n) => {
    const col = lookup.get(n)
    if (!col || col.derived || col.scored?.scale === name)
      throw new Error(
        tx('{0} 无法作为本量表的源题，请核对列名', 'Check the source item name for {0}.', n),
      )
    return { col, back: reversed.has(n) }
  })
  if (duration) {
    if (
      !lookup.has(duration) ||
      lookup.get(duration)?.derived ||
      items.includes(duration) ||
      duration === name
    )
      throw new Error(tx('请指定独立的作答时长源变量', 'Choose a separate response time column.'))
    if ((minTime ?? 0) < 0 || (maxTime ?? 0) < 0 || (minTime ?? 0) > (maxTime ?? Infinity))
      throw new Error(tx('请核对时长阈值', 'Check the response time limits.'))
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
    if (invalid.length)
      notes.push(
        message(
          '越界或非数值，待核查 {0}',
          'Out of range or nonnumeric: {0}',
          invalid.join(message('、', ', ')),
        ),
      )
    if (gaps.length) notes.push(message('缺失 {0}', 'Missing: {0}', gaps.join(message('、', ', '))))
    if (count < minimum) notes.push(message('有效题不足', 'Too few valid items'))
    const beforeFlags = notes.length
    if (straight && count >= 3 && count === items.length)
      notes.push(message('可能直线作答', 'Possible straightlining'))
    if (duration) {
      const time = row[duration]
      if (typeof time !== 'number' || missingRule(time, codes(duration)))
        notes.push(message('时长缺失或无效', 'Missing or invalid duration'))
      else if (time < (minTime ?? 0) || time > (maxTime ?? Infinity))
        notes.push(message('时长超出设置范围', 'Duration outside limits'))
    }
    const score =
      count >= minimum && !invalid.length
        ? rule.aggregate === 'mean'
          ? sum / count
          : sum
        : undefined
    if (score !== undefined && !Number.isFinite(score))
      throw new Error(tx('计分值超出数值范围', 'Score outside the numeric range.'))
    return { score, count, values, gaps, invalid, notes, flagged: notes.length > beforeFlags }
  }
}

export function addScale(data: DataRow[], cols: Variable[], rule: ScaleRule) {
  const message = rule.english ? translators.en : translators.zh
  const evaluate = scorer(cols, rule, message)
  const names = scoreNames(rule)
  const existing = new Set(cols.map((c) => c.name))
  const conflict = names.find((n) => existing.has(n))
  if (conflict || new Set(names).size !== names.length)
    throw new Error(
      tx(
        '{0} 与已有列或核查列重名，请修改计分列名',
        '{0} matches another column. Choose a different score name.',
        conflict ?? rule.name,
      ),
    )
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
    const added = [score, ...values, notes.join(message('，', ', ')) || message('正常', 'OK')]
    return { ...Object.fromEntries(names.map((n, i) => [n, added[i]])), ...row }
  })
  return { data: output, columns: [...generated, ...cols.filter((c) => !c.derived)] }
}
