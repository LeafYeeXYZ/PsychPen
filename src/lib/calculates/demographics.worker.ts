import { demographicReport } from './demographicReport'
import { modelWorker } from './modelWorker'

globalThis.addEventListener('message', modelWorker(demographicReport))
