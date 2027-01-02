import type { DataRow, Variable } from '../../types'
import { replaySteps, type Recipe } from '../records/recipe'
import { reviewTrials, type TrialStep, type TrialReview } from './experiment'

export type ExperimentJob = { data: DataRow[]; step: TrialStep } & (
  | { columns: Variable[]; positions?: number[] }
  | { prior: Recipe }
)

export function runExperiment(
  job: ExperimentJob,
): TrialReview & { history?: { data: DataRow[]; names: string[] } } {
  if ('prior' in job) {
    const { data, columns } = replaySteps(job.data, job.prior)
    return {
      ...reviewTrials(data, columns, job.step),
      history: { data, names: columns.map((c) => c.name) },
    }
  }
  return reviewTrials(job.data, job.columns, job.step, job.positions)
}
