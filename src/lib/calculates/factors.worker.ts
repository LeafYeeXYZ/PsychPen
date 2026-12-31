import { omega, type FactorInput } from 'psychpen/factors'

import { factorPlan } from '#psychpen-parallel'

import { modelWorker } from './modelWorker'
import { runParallel } from './parallel'
import type { OmegaInput } from './runFactors'

globalThis.addEventListener(
  'message',
  modelWorker((input: FactorInput | OmegaInput, progress) =>
    'groups' in input
      ? input.groups.map((columns) => omega(columns, input.factors))
      : runParallel(factorPlan(input, progress)),
  ),
)
