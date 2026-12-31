import { modelWorker } from './modelWorker'
import { buildProfileReport } from './profileReport'

globalThis.addEventListener('message', modelWorker(buildProfileReport))
