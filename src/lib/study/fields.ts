import type { Variable } from '../../types'
import type { Schema } from '../sheet/sav/types'

export const roles = [
  '未指定',
  '记录号',
  '被试 ID',
  '时点',
  '组别',
  '量表题目',
  '答题时长',
  '其他',
] as const
export type Role = (typeof roles)[number]
export interface Field {
  name: string
  label?: string
  role?: Role
  scale?: string
  lower?: number
  upper?: number
  values?: [string | number, string][]
  codes?: (string | number)[]
  range?: [number, number]
  showLabels?: boolean
}
export function savFields({ headers, internal }: Schema): Field[] {
  const byIndex = new Map(
    internal.levels.flatMap((s) => [...s.indices].map((i) => [i, s] as const)),
  )
  let offset = 1
  return headers.map((h, i) => {
    const name = (internal.names.get(h.name) || h.name).trim()
    const set = byIndex.get(offset)
    offset += 1 + h.trailers
    const display = internal.display[i]?.type
    const codes = [...h.missing.codes, ...h.missing.strings.map((v) => v.trimEnd())]
    const [a, b] = h.missing.range
    const values: [string | number, string][] | undefined = set
      ? h.code
        ? [...set.text]
        : [...set.map]
      : undefined
    return {
      name,
      label: h.label || undefined,
      scale: ['', '称名', '等级', '标度'][display],
      values,
      codes,
      range: a !== undefined && b !== undefined ? [a, b] : undefined,
    }
  })
}

export function suggestRole(name: string): Role {
  if (/^(被试|被试编号|被试ID|参与者|ID|subject|participant)$/i.test(name)) return '被试 ID'
  if (/^(记录|记录号|记录ID|编号|record)$/i.test(name)) return '记录号'
  if (/^(时点|时间|波次|time|wave)$/i.test(name)) return '时点'
  if (/^(组别|组|group|condition)$/i.test(name)) return '组别'
  if (/^(答题时长|作答时长|耗时|duration)$/i.test(name)) return '答题时长'
  if (/^(q|item|题目?)_?\d+$/i.test(name)) return '量表题目'
  return '未指定'
}
export function uniqueRole(fields: Field[], role: Role) {
  const columns = fields.filter((f) => f.role === role)
  return columns.length === 1 ? columns[0].name : ''
}
export function validateFields(fields: Field[]) {
  for (const field of fields) {
    const { lower, upper, name } = field
    if (lower !== undefined || upper !== undefined) {
      if (
        lower === undefined ||
        upper === undefined ||
        !Number.isFinite(lower) ||
        !Number.isFinite(upper) ||
        lower >= upper
      )
        throw new Error(name + ' 的量程必须同时填写上下界，且下界小于上界')
    }
  }
}
export function missingRule(value: unknown, col: Pick<Variable, 'missingValues' | 'missingRange'>) {
  const { missingValues, missingRange } = col
  return (
    value == null ||
    !!missingValues?.some((code) => value == code) ||
    !!(
      missingRange &&
      typeof value === 'number' &&
      value >= missingRange[0] &&
      value <= missingRange[1]
    )
  )
}
export function labelsFor(field?: Field) {
  return new Map(field?.showLabels ? field.values?.map(([v, label]) => [String(v), label]) : [])
}
