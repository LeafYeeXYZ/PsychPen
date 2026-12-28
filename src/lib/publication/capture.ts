import { renderPNG } from '../downloadImage'
import type { Figure } from '../plots/paper'
import { figureSVG, readyFonts } from '../plots/svg'
import { reportFigure } from './chart'
import type { PublicationChart } from './linked'

export async function printChart(spec: PublicationChart | Figure, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const svg = figureSVG('marks' in spec ? spec : reportFigure(spec))
  await readyFonts(svg)
  signal?.throwIfAborted()
  const png = await renderPNG(svg, 300, signal)
  signal?.throwIfAborted()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    const abort = () => reader.abort()
    signal?.addEventListener('abort', abort, { once: true })
    reader.addEventListener('loadend', () => signal?.removeEventListener('abort', abort))
    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Invalid data URL'))
    })
    reader.addEventListener('error', () => reject(reader.error))
    reader.addEventListener('abort', () => reject(signal?.reason))
    reader.readAsDataURL(png)
  })
}
