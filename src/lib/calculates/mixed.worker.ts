import { mixedModel } from '../statistics/mixed'
import { modelWorker } from './modelWorker'

globalThis.addEventListener('message', modelWorker(mixedModel))
