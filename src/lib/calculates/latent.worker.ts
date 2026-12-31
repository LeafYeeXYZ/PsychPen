import type { LatentInput } from 'psychpen/sem'

import { latentPlan } from '#psychpen-parallel'

import { modelWorker } from './modelWorker'
import { runParallel } from './parallel'

globalThis.addEventListener(
  'message',
  modelWorker((input: LatentInput, progress) => runParallel(latentPlan(input, progress))),
)
