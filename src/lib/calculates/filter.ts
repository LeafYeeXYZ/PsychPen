import type { DataRow, Variable } from '../../types'
import { compileExpression } from './expression'

export function filter(
  dataCols: Variable[],
  dataRows: DataRow[],
  criterion?: string,
  random?: () => number,
) {
  if (!criterion?.trim()) return dataRows
  const evaluate = compileExpression(criterion, dataCols, random)
  return dataRows.filter((row) => Boolean(evaluate(row)))
}
