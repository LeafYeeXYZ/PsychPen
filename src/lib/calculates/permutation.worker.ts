import { modelWorker } from './modelWorker'
import { buildPermutation } from './permutationReport'

globalThis.addEventListener('message', modelWorker(buildPermutation))
