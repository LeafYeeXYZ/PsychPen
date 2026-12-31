import type { LatentInput } from 'psychpen/sem'

import { latentPlan } from '#psychpen-parallel'

import type { AdvancedSemInput } from './advancedSem'
import { advancedSemTask } from './advancedSemTask'
import { modelWorker } from './modelWorker'
import { runParallel } from './parallel'

globalThis.addEventListener(
  'message',
  modelWorker((input: LatentInput | AdvancedSemInput, progress) =>
    'analysis' in input
      ? advancedSemTask(input, progress)
      : runParallel(latentPlan(input, progress)),
  ),
)
