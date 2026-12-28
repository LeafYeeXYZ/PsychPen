import { mixedModel } from 'psychpen/mixed'

import { modelWorker } from './modelWorker'

globalThis.addEventListener('message', modelWorker(mixedModel))
