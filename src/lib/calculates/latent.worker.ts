import { acceleratedOrdinal, latentModel, type LatentInput } from 'psychpen/sem'

import { withGpu } from './gpu'
import { modelWorker } from './modelWorker'

globalThis.addEventListener(
  'message',
  modelWorker(async (input: LatentInput, progress) => {
    const cpu = () => latentModel(input, progress)
    if (input.estimator !== 'WLSMV') return cpu()
    const p = input.groups[0].length
    const q = (p * (p - 1)) / 2 + 4 * p
    if (!input.groups.some((cols) => cols[0].length * q * q >= 1e9)) return cpu()
    return withGpu((compute) => acceleratedOrdinal(input, compute, progress), cpu)
  }),
)
