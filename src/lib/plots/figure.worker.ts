import type { WorkerReply } from '../calculates/task'
import { tx } from '../locale'
import { drawPlot } from './draw'
import type { PlotJob } from './generate'
import type { Figure } from './paper'

globalThis.addEventListener('message', ({ data }: MessageEvent<PlotJob>) => {
  let reply: WorkerReply<Figure>
  try {
    reply = { result: drawPlot(data.spec, data.rows, data.cols) }
  } catch (error) {
    reply = {
      error: error instanceof Error ? error.message : tx('无法绘图', 'Could not draw the plot.'),
    }
  }
  globalThis.postMessage(reply)
})
