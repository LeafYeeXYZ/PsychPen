import { tx } from '../../locale.ts'
import { quantile } from '../base.ts'
import type { Observation } from '../groups.ts'
import { rowSampler } from '../mediation/sample.ts'
import { remaining } from '../parallel/jobs.ts'
import { resample } from '../parallel/resample.ts'
import { prepareSemData, semOutput, type SemFit } from './advanced.ts'
import { latentColumns } from './columns.ts'
import type { MeasurementOptions } from './measurement.ts'
import { compile, specification, type SemModel } from './specification.ts'
import type { MeasurementValidity } from './validity.ts'
import { indices } from './validityIndices.ts'

export interface ValidityJob {
  kind: 'validity'
  columns: Float64Array[]
  levels: number[]
  options: MeasurementOptions
  model: SemModel
  width: number
  parameters: number
}

// Keep the draw and assignment order together so each CI follows its own point estimate.
function endpoints({ total, factors, htmt }: MeasurementValidity) {
  type CI = [number, number]
  const cr = (row: typeof total) => ({
    value: row.cr,
    set: (ci: CI) => {
      row.crCI = ci
    },
  })
  const result = [cr(total)]
  for (const row of factors) {
    result.push(cr(row))
    if (row.ave !== undefined)
      result.push({
        value: row.ave,
        set: (ci) => {
          row.aveCI = ci
        },
      })
  }
  for (const row of htmt)
    result.push({
      value: row.estimate,
      set: (ci) => {
        row.ci = ci
      },
    })
  return result
}

const failures = ['fit', 'improper', 'categories', 'undefined'] as const
export function validityTask({ columns, levels, options, model, width }: ValidityJob) {
  const spec = specification(model)
  const { variables } = spec
  const rows = Array.from({ length: columns[0].length }, (_, i) =>
    Object.fromEntries(variables.map((name, j) => [name, columns[j][i]])),
  )
  const invalid = failures.map((_, i) => {
    const out = Array<number>(width).fill(0)
    out[0] = i + 1
    return out
  })
  function evaluate(draw: Uint32Array) {
    for (const [j, count] of levels.entries()) {
      const values = new Set<number>()
      for (const i of draw) {
        values.add(columns[j][i])
        if (values.size === count) break
      }
      if (values.size !== count) return invalid[2]
    }
    try {
      const plan = prepareSemData(
        Array.from(draw, (i) => rows[i]),
        spec,
      )
      let step = plan.next()
      // Bootstrap workers own whole replicates. Compute ordinal panels locally.
      while (!step.done) {
        remaining(step.value)
        step = plan.next()
      }
      const { fit, sample } = step.value
      const compiled = compile(spec, variables, sample)
      const result = semOutput(spec, compiled, fit(compiled), sample, false)
      if (!result.diagnostics.proper || !result.diagnostics.identified) return invalid[1]
      // Only sign-invariant statistics are resampled. Template labels identify each factor.
      const values = endpoints(indices(options, result)).map((v) => v.value)
      return values.every(Number.isFinite) ? [0, ...values] : invalid[3]
    } catch {
      return invalid[0]
    }
  }
  return { evaluate, width }
}

export function* validityBootstrap(
  rows: readonly Observation[],
  options: MeasurementOptions,
  model: SemModel,
  fit: SemFit,
  result: MeasurementValidity,
  progress?: (message: string) => void,
) {
  const { bootstrap: requested = 0, seed = 2026 } = options
  const ordered = fit.estimator === 'WLSMV' ? fit.variables.length : 0
  const { groups, levels } = latentColumns(rows, fit.variables, undefined, false, ordered, false)
  const targets = endpoints(result)
  const width = 1 + targets.length
  const job: ValidityJob = {
    kind: 'validity',
    columns: groups[0],
    levels,
    options,
    model,
    width,
    parameters: fit.parameters.length,
  }
  const report = (count: number) => {
    if (count % 10 === 0 || count === requested)
      progress?.(tx('信效度重抽样 {0} / {1}', 'Measurement bootstrap {0} / {1}', count, requested))
  }
  report(0)
  const draws = Array.from({ length: width }, () => new Float64Array(requested))
  const { evaluate } = validityTask(job)
  yield* resample(job, evaluate, rowSampler(seed), draws, requested, (_, count) => report(count))
  const failed = { fit: 0, improper: 0, categories: 0, undefined: 0 }
  let used = 0
  for (const [i, code] of draws[0].entries()) {
    if (code) failed[failures[code - 1]]++
    else {
      for (let j = 1; j < width; j++) draws[j][used] = draws[j][i]
      used++
    }
  }
  result.bootstrap = { requested, used, failed }
  if (used < 0.9 * requested) return
  for (const [j, target] of targets.entries()) {
    if (!Number.isFinite(target.value)) continue
    const column = draws[j + 1].subarray(0, used).toSorted()
    target.set([quantile(column, 0.025, true), quantile(column, 0.975, true)])
  }
}
