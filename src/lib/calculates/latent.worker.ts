import { latentModel } from '../statistics/latent'
import { modelWorker } from './modelWorker'

globalThis.addEventListener('message', modelWorker(latentModel))
