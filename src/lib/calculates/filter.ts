import type { DataRow, Variable } from '../../types'
import { compileExpression } from './expression'

export function filter(dataCols: Variable[], dataRows: DataRow[], criterion?: string) {
  if (!criterion?.trim()) return dataRows
  const evaluate = compileExpression(criterion, dataCols)
  return dataRows.filter((row) => Boolean(evaluate(row)))
}
