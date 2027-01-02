import { modelWorker } from './modelWorker'
import { outlierReport } from './outlierReport'

globalThis.addEventListener('message', modelWorker(outlierReport))
