import { randomizeRows } from 'psychpen/sheet'

import { modelWorker } from '../calculates/modelWorker'

globalThis.addEventListener(
  'message',
  modelWorker((args: Parameters<typeof randomizeRows>) => randomizeRows(...args)),
)
