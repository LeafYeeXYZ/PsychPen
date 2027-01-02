import { modelWorker } from '../calculates/modelWorker'
import { runExperiment } from './experimentJob'

globalThis.addEventListener('message', modelWorker(runExperiment))
