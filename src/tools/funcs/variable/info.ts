import { z } from 'zod'

import { filteredCounts } from '../../../lib/calculates/describe'
import type { DataRow, Variable } from '../../../types'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

// Explicit selection keeps raw observations and future internal fields out of model context.
const summaryKeys = [
  'name',
  'type',
  'valid',
  'missing',
  'unique',
  'missingValues',
  'missingRange',
  'missingMethod',
  'missingRefer',
  'derived',
  'subVars',
  'dummy',
  'dummySource',
  'mean',
  'std',
  'min',
  'q1',
  'q2',
  'q3',
  'max',
  'mode',
] as const satisfies readonly (keyof Variable)[]

const pageSize = 40
const pageBytes = 40_000
const filterBytes = 8_000
export const workspaceDataBytes = pageBytes + filterBytes
const encoder = new TextEncoder()

function jsonBytes(value: unknown) {
  return encoder.encode(JSON.stringify(value)).byteLength
}

export function filterSummary(expression: string) {
  const full = { filterExpression: expression }
  if (expression.length <= filterBytes && jsonBytes(full) <= filterBytes) return full
  const preview = { filterExpression: '', filterExpressionTruncated: true }
  let remaining = filterBytes - jsonBytes(preview)
  let end = 0
  // Subtract the two JSON quotes around each escaped code point.
  for (const char of expression) {
    remaining -= jsonBytes(char) - 2
    if (remaining < 0) break
    end += char.length
  }
  return { ...preview, filterExpression: expression.slice(0, end) }
}

// Skip serialization when a field already exceeds the byte budget.
function canMeasure(value: unknown, remaining: number) {
  if (typeof value === 'string') return value.length <= remaining
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item !== 'string' && !Number.isFinite(item)) return false
      remaining -= typeof item === 'string' ? item.length + 3 : 2
      if (remaining < 0) return false
    }
  }
  return true
}

type SummaryKey = (typeof summaryKeys)[number]
type Summary = Partial<Pick<Variable, SummaryKey>> & {
  omittedFields?: SummaryKey[]
  afterFilter?: ReturnType<typeof filteredCounts>
}

function subVariables({ standard, center, discrete }: NonNullable<Variable['subVars']>) {
  return {
    standard,
    center,
    discrete: discrete && { method: discrete.method, groups: discrete.groups },
  }
}

function summarize(col: Variable, filteredRows?: DataRow[]) {
  const summary: Summary = {}
  const omitted: SummaryKey[] = []
  // Reserve space for omission markers, filtered counts and pagination.
  let remaining = pageBytes - 512
  for (const key of summaryKeys) {
    const value =
      key === 'subVars' && col.subVars
        ? subVariables(col.subVars)
        : key === 'dummy' && col.dummy
          ? { reference: col.dummy.reference, prefix: col.dummy.prefix }
          : col[key]
    if (value === undefined) continue
    const field = { [key]: value }
    const bytes = canMeasure(value, remaining) ? jsonBytes(field) : Infinity
    if (bytes > remaining) {
      // Truncation could select another column or alter a missing-value definition.
      omitted.push(key)
    } else {
      Object.assign(summary, field)
      remaining -= bytes
    }
  }
  if (omitted.length) summary.omittedFields = omitted
  if (filteredRows) summary.afterFilter = filteredCounts(filteredRows, col.name)
  return summary
}

export const variableInfo = defineTool(
  Funcs.GET_VARIABLE_INFO,
  '查看变量摘要',
  '查找变量表中的筛选前摘要和处理设置。众数并列取最小值，多个观测值互异时无众数。afterFilter 给出筛选后的有效、缺失和唯一值数。query 是列名中的文字，不区分大小写。按 nextOffset 翻页。不会返回原始行。',
  z.strictObject({
    query: z.string().optional(),
    offset: z.number().int().nonnegative().optional(),
  }),
)

export function variablePage(
  cols: Variable[],
  { query, offset = 0 }: z.infer<typeof variableInfo.schema> = {},
  filteredRows?: DataRow[],
) {
  const text = query?.toLowerCase()
  const matches = text ? cols.filter((col) => col.name.toLowerCase().includes(text)) : cols
  const variables: Summary[] = []
  let remaining =
    pageBytes - jsonBytes({ variableCount: matches.length, variables, nextOffset: matches.length })
  for (const col of matches.slice(offset, offset + pageSize)) {
    const summary = summarize(col, filteredRows)
    remaining -= jsonBytes(summary) + 1
    if (remaining < 0) break
    variables.push(summary)
  }
  const end = offset + variables.length
  return {
    variableCount: matches.length,
    variables,
    nextOffset: end < matches.length ? end : undefined,
  }
}
