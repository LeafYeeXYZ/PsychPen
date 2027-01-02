import { renderPNG } from '../downloadImage'
import type { Figure } from '../plots/paper'
import { figureSVG } from '../plots/svg'
import { reportFigure } from './chart'
import type { PublicationChart } from './linked'

export function printChart(spec: PublicationChart | Figure, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const svg = figureSVG('marks' in spec ? spec : reportFigure(spec))
  return renderPNG(svg, 300, signal)
}
