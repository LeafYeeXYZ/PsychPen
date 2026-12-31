import { modelWorker } from './modelWorker'
import { buildFactorial } from './multiReport'

globalThis.addEventListener('message', modelWorker(buildFactorial))
