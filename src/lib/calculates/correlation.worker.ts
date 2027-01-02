import { buildMatrix } from './correlationReports'
import { modelWorker } from './modelWorker'

globalThis.addEventListener('message', modelWorker(buildMatrix))
