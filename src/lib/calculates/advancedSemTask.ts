import {
  fitEsem,
  fitLatentInteraction,
  type secondOrderInvariance,
  type fitMimic,
  type longitudinalInvariance,
  type MeasurementOptions,
  type MeasurementValidity,
  type SemComparison,
  type SemFit,
  type SemModel,
} from 'psychpen/sem'

import {
  compareSemPlan,
  longitudinalPlan,
  measurementPlan,
  mimicPlan,
  secondOrderPlan,
} from '#psychpen-parallel'

import type { AdvancedSemInput } from './advancedSem'
import { runParallel } from './parallel'

type CustomFields = 'maxGradient' | 'defined' | 'wald' | 'constraints'
type Model = Omit<SemFit, CustomFields> & Partial<Pick<SemFit, CustomFields>>

type ExtendedModels = {
  longitudinal: typeof longitudinalInvariance
  secondOrderInvariance: typeof secondOrderInvariance
  mimic: typeof fitMimic
  interaction: typeof fitLatentInteraction
}
type Extension = {
  [K in keyof ExtendedModels]: {
    kind: K
    options: Parameters<ExtendedModels[K]>[1]
    result: ReturnType<ExtendedModels[K]>
  }
}[keyof ExtendedModels]

export interface AdvancedSemResult {
  models: Model[]
  specs: SemModel[]
  comparisons: SemComparison['comparisons']
  measurement?: {
    kind: MeasurementOptions['kind']
    validity?: MeasurementValidity
  }
  rotation?: ReturnType<typeof fitEsem>['rotation']
  extension?: Extension
}

function extended(extension: Extension): AdvancedSemResult {
  return { models: [], specs: [], comparisons: [], extension }
}

export async function advancedSemTask(
  input: AdvancedSemInput,
  progress: (message: string) => void,
): Promise<AdvancedSemResult> {
  switch (input.analysis) {
    case 'longitudinal':
      return extended({
        kind: input.analysis,
        options: input.options,
        result: await runParallel(longitudinalPlan(input.data, input.options)),
      })
    case 'secondOrderInvariance':
      return extended({
        kind: input.analysis,
        options: input.options,
        result: await runParallel(secondOrderPlan(input.data, input.options)),
      })
    case 'mimic':
      return extended({
        kind: input.analysis,
        options: input.options,
        result: await runParallel(mimicPlan(input.data, input.options)),
      })
    case 'interaction':
      return extended({
        kind: input.analysis,
        options: input.options,
        result: fitLatentInteraction(input.data, input.options),
      })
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
