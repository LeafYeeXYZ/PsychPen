import { tx } from '../../locale.ts'
import { correlation, eigen, type Matrix } from '../matrix.ts'
import { polyMatrixPlan } from '../ordinal.ts'
import { remaining } from '../parallel/jobs.ts'
import { mixedMatrixPlan } from './mixed.ts'

export function checkMatrix(r: Matrix) {
  const decomposition = eigen(r)
  const { values } = decomposition
  if (!(values[values.length - 1] > 1e-8))
    throw new Error(
      tx(
        '相关矩阵非正定，请检查重复题、线性相关或稀疏的有序类别',
        'The correlation matrix is not positive definite. Check for duplicate items, collinearity or sparse categories',
      ),
    )
  return decomposition
}

export function* itemMatrixPlan(
  columns: Float64Array[],
  ordinal: boolean,
  ordinalItems?: number[],
) {
  if (ordinalItems !== undefined) return yield* mixedMatrixPlan(columns, ordinalItems)
  if (ordinal) return yield* polyMatrixPlan(columns)
  return correlation(columns)
}

// The outer resampling plan already owns the Worker budget.
export function resampledMatrix(
  columns: Float64Array[],
  ordinal: boolean,
  ordinalItems?: number[],
) {
  const plan = itemMatrixPlan(columns, ordinal, ordinalItems)
  let step = plan.next()
  while (!step.done) {
    remaining(step.value)
    step = plan.next()
  }
  checkMatrix(step.value)
  return step.value
}
