import { z } from 'zod'

import { filteredCounts } from '../../../lib/calculates/describe'
import type { DataRow, Variable } from '../../../types'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

// 只让明确列出的摘要进入模型上下文，排除原始观测及未来新增的内部字段。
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
  // 按码点计算 JSON 转义后的大小，去掉每次序列化字符串的两侧引号。
  for (const char of expression) {
    remaining -= jsonBytes(char) - 2
    if (remaining < 0) break
    end += char.length
  }
  return { ...preview, filterExpression: expression.slice(0, end) }
}

// 在序列化前排除显然超长的内容。缺失值仅允许界面和工具支持的文本和数值。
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
  // 给省略标记、筛选后计数和分页信息留出空间，保证一页至少容纳一列。
  let remaining = pageBytes - 512
  for (const key of summaryKeys) {
    const value = key === 'subVars' && col.subVars ? subVariables(col.subVars) : col[key]
    if (value === undefined) continue
    const field = { [key]: value }
    const bytes = canMeasure(value, remaining) ? jsonBytes(field) : Infinity
    if (bytes > remaining) {
      // 列名与设置必须完整，不可把前缀误作另一列或完整的缺失值定义。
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
  '查找变量表中的筛选前摘要和处理设置。应用筛选后，afterFilter 单列出筛选后的有效、缺失和唯一值数。query 是列名中的文字，不区分大小写。按 nextOffset 翻页。不会返回原始行。',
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
