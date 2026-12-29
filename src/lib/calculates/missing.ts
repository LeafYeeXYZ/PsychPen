import { mean, median } from 'psychpen/descriptive'

import { ALLOWED_INTERPOLATION_METHODS as Method, type DataRow, type Variable } from '../../types'
import { tx } from '../locale'
import { missingRule } from '../study/fields'

type Point = { x: number; first: number; value: number; count: number }

// Lagrange interpolation uses the mean at each x. Nearest neighbors use the earliest row.
function points(rows: DataRow[], name: string, refer: string) {
  const grouped = new Map<number, Point>()
  for (const [index, row] of rows.entries()) {
    const x = row[refer]
    const y = row[name]
    if (typeof x === 'string')
      throw new Error(
        tx('请将插值参考变量 {0} 换为数值变量', 'Select a numeric reference instead of {0}', refer),
      )
    if (typeof x !== 'number' || typeof y !== 'number') continue
    const point = grouped.get(x)
    if (point) {
      point.count++
      point.value += (y - point.value) / point.count
    } else grouped.set(x, { x, first: index, value: y, count: 1 })
  }
  if (!grouped.size)
    throw new Error(tx('没有可用的插值参考点', 'No reference points available for imputation'))
  return [...grouped.values()].toSorted((a, b) => a.x - b.x)
}

function lowerBound(samples: Point[], x: number) {
  let left = 0
  let right = samples.length
  while (left < right) {
    const mid = Math.floor((left + right) / 2)
    if (samples[mid].x < x) left = mid + 1
    else right = mid
  }
  return left
}

function nearest(samples: Point[], x: number, index: number) {
  if (index === 0) return samples[0]
  const left = samples[index - 1]
  const right = samples[index]
  if (!right) return left
  const delta = x - left.x - (right.x - x)
  return delta < 0 || (delta === 0 && left.first < right.first) ? left : right
}

/**
 * Use the mean at an exact match or interpolate with up to three points on each side.
 * 参考值完全匹配时取观测均值，否则左右各取至多三个点插值。
 */
function lagrange(samples: Point[], x: number, index: number) {
  if (samples[index]?.x === x) return samples[index].value
  const neighbors = samples.slice(Math.max(0, index - 3), index + 3)
  let result = 0
  for (const current of neighbors) {
    let term = current.value
    for (const other of neighbors) {
      if (current !== other) term *= (x - other.x) / (current.x - other.x)
    }
    result += term
  }
  return Number.isFinite(result) ? result : undefined
}

function interpolate(
  rows: DataRow[],
  { name, missingMethod: method, missingRefer: refer }: Variable,
) {
  const values = rows.map((row) => row[name])
  const valid = values.filter((v) => typeof v === 'number')
  if (!valid.length || values.some((v) => typeof v === 'string'))
    throw new Error(
      tx(
        '插值需要数值列，请更换 {0} 列',
        'Choose a numeric column instead of {0} for imputation',
        name,
      ),
    )
  if (valid.length === values.length) return values
  if (method === Method.MEAN || method === Method.MEDIAN) {
    const fill = method === Method.MEAN ? mean(valid) : median(valid)
    return values.map((value) => value ?? fill)
  }
  if (!refer || refer === name)
    throw new Error(
      tx('请选择其他数值变量作为插值参考变量', 'Choose another numeric variable as the reference'),
    )
  const samples = points(rows, name, refer)
  return values.map((value, i) => {
    const x = rows[i][refer]
    if (value !== undefined || typeof x !== 'number') return value
    const index = lowerBound(samples, x)
    return method === Method.NEAREST
      ? values[nearest(samples, x, index).first]
      : lagrange(samples, x, index)
  })
}

/**
 * Impute each column from the same copy of the rows after marking all missing values.
 * 统一标记缺失值后，各列基于同一份数据副本独立插值。
 */
export function missing(dataCols: Variable[], dataRows: DataRow[]) {
  const copy = dataRows.map((row) => ({ ...row }))
  for (const col of dataCols) {
    if (!col.missingValues?.length && !col.missingRange) continue
    for (const row of copy) if (missingRule(row[col.name], col)) row[col.name] = undefined
  }
  const changes = dataCols
    .filter((col) => col.missingMethod)
    .map((col) => ({ name: col.name, values: interpolate(copy, col) }))
  for (const { name, values } of changes) {
    for (const [index, value] of values.entries()) copy[index][name] = value
  }
  return { updatedCols: dataCols, updatedRows: copy }
}
