import { buildMissingReport } from './missingDataReport'
import { modelWorker } from './modelWorker'

globalThis.addEventListener('message', modelWorker(buildMissingReport))
