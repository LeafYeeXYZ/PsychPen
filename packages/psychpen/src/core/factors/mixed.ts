import { tx } from '../../locale.ts'
import { correlation, identity } from '../matrix.ts'
import { standardizedGroups } from '../moments.ts'
import { ordinalColumn, pairPlan, polychoricSolver, type PairJob } from '../ordinal.ts'
import { remaining } from '../parallel/jobs.ts'

export function* mixedMatrixPlan(columns: Float64Array[], ordinalItems: number[]) {
  const ordered = new Set(Array.isArray(ordinalItems) ? ordinalItems : [])
  if (
    !ordered.size ||
    ordered.size >= columns.length ||
    ordered.size !== ordinalItems.length ||
    [...ordered].some((i) => !Number.isInteger(i) || i < 0 || i >= columns.length)
  )
    throw new RangeError(
      tx(
        '请指定不重复的有序题列号，至少保留一道连续题',
        'Specify distinct ordinal item indices and leave at least one continuous item',
      ),
    )
  // The pair scheduler expects ordinal columns first. Restore the input order on output.
  const ids = columns.map((_, i) => i)
  const indices = ids.filter((i) => ordered.has(i))
  const continuous = ids.filter((i) => !ordered.has(i))
  const order = [...indices, ...continuous]
  const values = continuous.map((i) => columns[i])
  const model: PairJob = {
    kind: 'ordinal',
    mode: 'polychoric',
    items: indices.map((i) => ordinalColumn(columns[i])),
    correction: 'none',
    standardized: values.map((column) => {
      const scaled = standardizedGroups([column])
      if (!scaled)
        throw new Error(tx('题目没有变异或取值异常', 'Check for constant items or invalid values'))
      return scaled.columns[0]
    }),
  }
  const matrix = identity(columns.length)
  const pearson = correlation(values)
  for (const [i, a] of continuous.entries())
    for (let j = 0; j < i; j++) matrix[a][continuous[j]] = matrix[continuous[j]][a] = pearson[i][j]
  yield* pairPlan(model, polychoricSolver(model), (i, j, _k, pair) => {
    matrix[order[i]][order[j]] = matrix[order[j]][order[i]] = pair.value
  })
  return matrix
}

// A resample may already be running in a Worker.
export function mixedMatrix(columns: Float64Array[], ordinalItems: number[]) {
  const plan = mixedMatrixPlan(columns, ordinalItems)
  let step = plan.next()
  while (!step.done) {
    remaining(step.value)
    step = plan.next()
  }
  return step.value
}
