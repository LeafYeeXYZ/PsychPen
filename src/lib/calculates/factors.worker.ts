import { exploratory, omega, type FactorInput } from '../statistics/factors'
import { modelWorker } from './modelWorker'
import type { OmegaInput } from './runFactors'

globalThis.addEventListener(
  'message',
  modelWorker((input: FactorInput | OmegaInput, progress) =>
    'groups' in input
      ? input.groups.map((columns) => omega(columns, input.factors))
      : exploratory(input, progress),
  ),
)
