import type { DataRow, Variable } from '../../types'
import { missingRule } from './fields'

export function alignPosterior(text: string, all: DataRow[], filtered: DataRow[], key: Variable) {
  const [header, ...lines] = text.trim().split(/\r?\n/)
  const fields = header.split(',')
  if (
    fields[0] !== '筛选后行号' ||
    fields[1] !== '最可能类别' ||
    !lines.length ||
    fields.length < 3 ||
    fields.slice(2).some((s, i) => s !== '类别 ' + (i + 1) + ' 后验概率')
  )
    throw new Error('无法识别本次后验概率表')
  if (!key.name || key.missingMethod || key.derived || key.scored)
    throw new Error('请选择未经插值的唯一标识')
  if (fields.includes(key.name)) throw new Error('标识与结果列同名，请换用其他列')
  function identifier(row: DataRow) {
    const value = row[key.name]
    if (!Object.hasOwn(row, key.name) || missingRule(value, key) || !String(value).trim())
      throw new Error('标识含有缺失值，无法对齐')
    return String(value).trim()
  }
  const index = new Map<string, number>()
  all.forEach((row, i) => {
    const code = identifier(row)
    if (index.has(code)) throw new Error('标识重复，请使用每行唯一的记录号')
    index.set(code, i)
  })
  const hits = new Map<number, number[]>()
  for (const line of lines) {
    const cells = line.split(',')
    const numbers = cells.map(Number)
    const [pos, group, ...probs] = numbers
    if (
      fields.length !== cells.length ||
      cells.some((c) => !c.trim()) ||
      !Number.isSafeInteger(pos) ||
      pos < 1 ||
      pos > filtered.length ||
      !Number.isInteger(group) ||
      group < 1 ||
      group > probs.length ||
      probs.some((p) => !Number.isFinite(p) || p < 0 || p > 1) ||
      Math.abs(probs.reduce((a, b) => a + b, 0) - 1) > 1e-6
    )
      throw new Error('后验概率或行号异常，已停止对齐')
    const target = index.get(identifier(filtered[pos - 1]))
    if (target === undefined || hits.has(target)) throw new Error('后验表与当前数据不匹配')
    hits.set(target, numbers)
  }
  const rowAt = (i: number): DataRow => ({
    [key.name]: all[i][key.name],
    ...Object.fromEntries(fields.map((n, k) => [n, hits.get(i)?.[k]])),
  })
  return { header: [key.name, ...fields], count: hits.size, rowAt }
}
