import { scaleScorer, type ScaleScoringRule, type ScalePartScore } from 'psychpen/reliability'

import type { DataRow, Variable } from '../../types'
import { translators, tx, type Translate } from '../locale'
import { missingRule } from './fields'

export interface ScaleRule extends ScaleScoringRule {
  english?: boolean
  reverse: string[]
  missing: (string | number)[]
  duration?: string
  minTime?: number
  maxTime?: number
}
function scoreNames(rule: ScaleRule) {
  const check = rule.english ? '_check' : '_核查'
  return [
    rule.name,
    ...rule.items.map((n) => rule.name + '_' + n),
    rule.name + check,
    ...(rule.dimensions ?? []).flatMap(({ name }) => [name, name + check]),
  ]
}
export function validateScoreNames(cols: Variable[], rules: ScaleRule[], replace = false) {
  const targets = new Set(rules.map((rule) => rule.name))
  const existing = new Set(
    cols.filter((c) => !(replace && c.scored && targets.has(c.scored.scale))).map((c) => c.name),
  )
  for (const rule of rules) {
    for (const name of scoreNames(rule)) {
      if (name === '__proto__')
        throw new Error(tx('请更换计分列名', 'Choose a different score name.'))
      if (existing.has(name))
        throw new Error(
          tx(
            '{0} 与已有列或核查列重名，请修改计分列名',
            '{0} matches another column. Choose a different score name.',
            name,
          ),
        )
      existing.add(name)
    }
  }
}
export function describeRule(rule: ScaleRule, detailed = false) {
  const overall = tx(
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
  return [
    overall,
    ...(rule.dimensions ?? []).map((part) =>
      tx(
        '{0}（{1}，{2}，至少 {3} 题有效）',
        '{0} ({1}, {2}, minimum {3} valid items)',
        part.name,
        part.items.join(tx('、', ', ')),
        part.aggregate === 'mean' ? tx('均分', 'mean') : tx('合计', 'sum'),
        part.minimum,
      ),
    ),
  ].join(' · ')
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
function scaleSource(cols: Variable[], rule: ScaleRule) {
  const { items, reverse, name, duration, minTime, maxTime } = rule
  const lookup = new Map(cols.map((v) => [v.name, v]))
  checkReverse(reverse, cols)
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
  for (const n of items) {
    const col = lookup.get(n)
    if (!col || col.derived || col.scored?.scale === name)
      throw new Error(
        tx('{0} 无法作为本量表的源题，请核对列名', 'Check the source item name for {0}.', n),
      )
  }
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
  const missing = rule.itemMissing ?? captureRule(rule, cols).itemMissing
  return {
    rule: { ...rule, itemMissing: missing?.filter((c) => c.name !== duration) },
    timeCodes: missing?.find((c) => c.name === duration) ?? {},
  }
}

function notesFor(part: ScalePartScore, minimum: number, message: Translate) {
  const { gaps, invalid, count } = part
  const notes: string[] = []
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
  if (part.straight) notes.push(message('可能直线作答', 'Possible straightlining'))
  return notes
}
export function batchScorer(cols: Variable[], rules: ScaleRule[], preview = false) {
  const sources = rules.map((rule) => scaleSource(cols, rule))
  const evaluate = scaleScorer(sources.map((s) => s.rule))
  return (row: DataRow) =>
    evaluate(row).map((result, index) => {
      const { rule, timeCodes } = sources[index]
      const { duration, minTime, maxTime } = rule
      const message = preview ? tx : rule.english ? translators.en : translators.zh
      const notes = notesFor(result, rule.minimum, message)
      const beforeTime = notes.length
      if (duration) {
        const time = row[duration]
        if (typeof time !== 'number' || missingRule(time, timeCodes))
          notes.push(message('时长缺失或无效', 'Missing or invalid duration'))
        else if (time < (minTime ?? 0) || time > (maxTime ?? Infinity))
          notes.push(message('时长超出设置范围', 'Duration outside limits'))
      }
      const dimensions = result.dimensions.map((part, i) => ({
        ...part,
        notes: notesFor(part, (rule.dimensions ?? [])[i].minimum, message),
      }))
      return { ...result, dimensions, notes, flagged: result.straight || notes.length > beforeTime }
    })
}

export function scorer(cols: Variable[], rule: ScaleRule) {
  const evaluate = batchScorer(cols, [rule], true)
  return (row: DataRow) => evaluate(row)[0]
}

export function addScales(data: DataRow[], cols: Variable[], rules: ScaleRule[]) {
  validateScoreNames(cols, rules)
  // Prepending each rule preserves the column order of individual replay steps.
  const ordered = rules.toReversed()
  const evaluate = batchScorer(cols, ordered)
  const generated = ordered.flatMap((rule) => {
    const reversed = new Set(rule.reverse)
    return scoreNames(rule).map((name, i) => ({
      name,
      scored: {
        scale: rule.name,
        original: rule.items[i - 1],
        reversed: reversed.has(rule.items[i - 1]),
      },
    }))
  })
  const output = data.map((row) => {
    const added = evaluate(row).flatMap(({ values, score, notes, dimensions }, i) => {
      const message = ordered[i].english ? translators.en : translators.zh
      const check = (checks: string[]) => checks.join(message('，', ', ')) || message('正常', 'OK')
      return [
        score,
        ...values,
        check(notes),
        ...dimensions.flatMap((d) => [d.score, check(d.notes)]),
      ]
    })
    return { ...Object.fromEntries(generated.map(({ name }, i) => [name, added[i]])), ...row }
  })
  return { data: output, columns: [...generated, ...cols.filter((c) => !c.derived)] }
}

export function addScale(data: DataRow[], cols: Variable[], rule: ScaleRule) {
  return addScales(data, cols, [rule])
}
