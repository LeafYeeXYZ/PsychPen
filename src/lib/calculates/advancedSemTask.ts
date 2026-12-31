import {
  fitEsem,
  type MeasurementOptions,
  type MeasurementValidity,
  type SemComparison,
  type SemFit,
  type SemModel,
} from 'psychpen/sem'

import { compareSemPlan, measurementPlan } from '#psychpen-parallel'

import type { AdvancedSemInput } from './advancedSem'
import { runParallel } from './parallel'

type Model = Omit<SemFit, 'maxGradient' | 'defined' | 'wald'> &
  Partial<Pick<SemFit, 'maxGradient' | 'defined' | 'wald'>>

export interface AdvancedSemResult {
  models: Model[]
  specs: SemModel[]
  comparisons: SemComparison['comparisons']
  measurement?: {
    kind: MeasurementOptions['kind']
    validity?: MeasurementValidity
  }
  rotation?: ReturnType<typeof fitEsem>['rotation']
}

export async function advancedSemTask(
  input: AdvancedSemInput,
  progress: (message: string) => void,
): Promise<AdvancedSemResult> {
  switch (input.analysis) {
    case 'custom':
      return { ...(await runParallel(compareSemPlan(input.data, input.specs))), specs: input.specs }
    case 'measurement': {
      const { model, fit, validity } = await runParallel(
        measurementPlan(input.data, input.options, progress),
      )
      return {
        models: [fit],
        specs: [model],
        comparisons: [],
        measurement: { kind: input.options.kind, validity },
      }
    }
    case 'esem': {
      const result = fitEsem(input.data, input.options)
      const name = result.rotation === 'biquartimin' ? 'Bifactor-ESEM' : 'ESEM'
      const variables = [...result.items, ...(result.outcome ? [result.outcome] : [])]
      return {
        models: [{ ...result, name, variables, converged: true }],
        specs: [],
        comparisons: [],
        rotation: result.rotation,
      }
    }
  }
}
