import { latentModel, type LatentInput } from 'psychpen/sem'

import { modelWorker } from './modelWorker'

globalThis.addEventListener(
  'message',
  modelWorker((input: LatentInput, progress) => latentModel(input, progress)),
)
