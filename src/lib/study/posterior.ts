import type { DataRow, Variable } from '../../types'
import { tx } from '../locale'
import { translators } from '../locale'
import { missingRule } from './fields'
import { posteriorHeader } from './posteriorHeader'

export function alignPosterior(text: string, all: DataRow[], filtered: DataRow[], key: Variable) {
  const [header, ...lines] = text.trim().split(/\r?\n/)
  const fields = header.split(',')
  if (
    !lines.length ||
    fields.length < 3 ||
    fields.length > 10 ||
    !Object.values(translators).some((tr) => posteriorHeader(fields.length - 2, tr) === header)
  )
    throw new Error(tx('无法识别本次后验概率表', 'Unrecognized posterior probability table.'))
  if (!key.name || key.missingMethod || key.derived || key.scored)
    throw new Error(
      tx('请选择未经插值的唯一标识', 'Select a unique identifier without imputation.'),
    )
  if (fields.includes(key.name))
    throw new Error(
      tx('标识与结果列同名，请换用其他列', 'This ID matches a result column. Choose another ID.'),
    )
  function identifier(row: DataRow) {
    const value = row[key.name]
    if (!Object.hasOwn(row, key.name) || missingRule(value, key) || !String(value).trim())
      throw new Error(tx('标识含有缺失值，无法对齐', 'The ID column has missing values.'))
    return String(value).trim()
  }
  const index = new Map<string, number>()
  all.forEach((row, i) => {
    const code = identifier(row)
    if (index.has(code))
      throw new Error(
        tx(
          '标识重复，请使用每行唯一的记录号',
          'Duplicate IDs. Use a unique record ID for each row.',
        ),
      )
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
      throw new Error(
        tx('后验概率或行号异常，已停止对齐', 'Invalid row number or posterior probability.'),
      )
    const target = index.get(identifier(filtered[pos - 1]))
    if (target === undefined || hits.has(target))
      throw new Error(
        tx('后验表与当前数据不匹配', 'The posterior table does not match these data.'),
      )
    hits.set(target, numbers)
  }
  const rowAt = (i: number): DataRow => ({
    [key.name]: all[i][key.name],
    ...Object.fromEntries(fields.map((n, k) => [n, hits.get(i)?.[k]])),
  })
  return { header: [key.name, ...fields], count: hits.size, rowAt }
}
