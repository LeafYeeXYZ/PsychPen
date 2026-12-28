import { latentModel } from 'psychpen/sem'

import { modelWorker } from './modelWorker'

globalThis.addEventListener('message', modelWorker(latentModel))
