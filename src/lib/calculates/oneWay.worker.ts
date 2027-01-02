import { buildOneWayAnova } from './analysisReports'
import { modelWorker } from './modelWorker'

globalThis.addEventListener('message', modelWorker(buildOneWayAnova))
