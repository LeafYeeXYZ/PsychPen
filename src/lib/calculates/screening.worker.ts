import { modelWorker } from './modelWorker'
import { buildScreeningReport } from './screeningReport'

globalThis.addEventListener('message', modelWorker(buildScreeningReport))
