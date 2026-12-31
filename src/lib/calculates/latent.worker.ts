import type { LatentInput } from 'psychpen/sem'

import { compareSemPlan, latentPlan } from '#psychpen-parallel'

import type { AdvancedSemInput } from './advancedSem'
import { modelWorker } from './modelWorker'
import { runParallel } from './parallel'

globalThis.addEventListener(
  'message',
  modelWorker((input: LatentInput | AdvancedSemInput, progress) =>
    'specs' in input
      ? runParallel(compareSemPlan(input.data, input.specs))
      : runParallel(latentPlan(input, progress)),
  ),
)
