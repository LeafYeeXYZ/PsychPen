import { modelWorker } from '../calculates/modelWorker'
import { combine } from './combine'

globalThis.addEventListener('message', modelWorker(combine))
