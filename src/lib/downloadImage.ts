import { downloadFile } from './download'
import { tx } from './locale'
import { embeddedSVG, readyFonts, sourceFigure, labelWidth } from './plots/svg'
import { yieldToPaint } from './utils'

export type ImageFormat = 'svg' | 300 | 600

/**
 * Set the PNG print resolution in DPI without resampling pixels.
 * 设置 PNG 打印分辨率（DPI），保持像素不变。
 */
export async function pngResolution(png: Blob, dpi: number) {
  const bytes = new Uint8Array(await png.arrayBuffer())
  const header = new DataView(bytes.buffer)
  const physical = new Uint8Array(21)
  const view = new DataView(physical.buffer)
  view.setUint32(0, 9)
  view.setUint32(4, 0x70485973)
  view.setUint32(8, Math.round(dpi / 0.0254))
  view.setUint32(12, Math.round(dpi / 0.0254))
  physical[16] = 1
  let crc = 0xffffffff
  for (let i = 4; i < 17; i++) {
    crc ^= physical[i]
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  view.setUint32(17, crc ^ 0xffffffff)
  for (let i = 8; i + 12 <= bytes.length;) {
    const type = header.getUint32(i + 4)
    const next = i + header.getUint32(i) + 12
    if (type === 0x70485973 || type === 0x49444154)
      return new Blob(
        [bytes.subarray(0, i), physical, bytes.subarray(type === 0x70485973 ? next : i)],
        { type: 'image/png' },
      )
    i = next
  }
  throw new Error(tx('无法写入图片分辨率。', 'Could not set the image resolution.'))
}

export async function renderPNG(source: SVGSVGElement, dpi: 300 | 600 = 300, signal?: AbortSignal) {
  const { width, height } = source.viewBox.baseVal
  const w = Math.round((width * dpi) / 152.4),
    h = Math.round((height * dpi) / 152.4)
  if (w * h > 32_000_000 || Math.max(w, h) > 16384)
    throw new Error(
      tx(
        '图片过大，请选择 SVG、300 dpi 或更小的图宽。',
        'The bitmap is too large. Choose SVG, 300 dpi or a smaller width.',
      ),
    )
  signal?.throwIfAborted()
  const { marks } = sourceFigure(source)
  await readyFonts(source)
  signal?.throwIfAborted()
  const canvas = document.createElement('canvas')
  try {
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(tx('无法创建导出画布。', 'Could not create an export canvas.'))
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.scale(w / width, h / height)
    ctx.lineJoin = 'round'
    let start = performance.now()
    // SVG image decoders can resolve before webfonts load. Use the same marks and
    // the document's loaded faces so the first PNG also contains every label.
    for (const mark of marks) {
      if (performance.now() - start > 32) {
        await yieldToPaint(signal)
        start = performance.now()
      }
      ctx.save()
      if (mark.kind === 'path') {
        const path = new Path2D(mark.d)
        ctx.globalAlpha = mark.opacity
        if (mark.fill !== 'none') {
          ctx.fillStyle = mark.fill
          // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- CanvasRenderingContext2D.fill(Path2D)
          ctx.fill(path)
        }
        if (mark.width > 0 && mark.stroke !== 'none') {
          ctx.lineWidth = mark.width
          ctx.strokeStyle = mark.stroke
          if (mark.dash) ctx.setLineDash(mark.dash.split(' ').map(Number))
          ctx.stroke(path)
        }
      } else {
        ctx.translate(mark.x, mark.y)
        if (mark.angle) ctx.rotate((mark.angle * Math.PI) / 180)
        ctx.fillStyle = mark.fill
        ctx.textAlign = 'left'
        const { parts, measured, width: target } = labelWidth(ctx, mark.label, mark.size)
        if (measured > target && target > 0) ctx.scale(target / measured, 1)
        let x = mark.anchor === 'end' ? -measured : mark.anchor === 'middle' ? -measured / 2 : 0
        for (const part of parts) {
          ctx.font = part.font
          ctx.fillText(part.text, x, part.offset)
          x += part.width
        }
      }
      ctx.restore()
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    signal?.throwIfAborted()
    if (!blob?.size)
      throw new Error(
        tx('图片生成失败，请缩小图表后重试。', 'Reduce the figure size and try again.'),
      )
    return await pngResolution(blob, dpi)
  } finally {
    canvas.width = canvas.height = 0
  }
}

export async function chartFile(id: string, format: ImageFormat, signal?: AbortSignal) {
  const host = document.getElementById(id)
  const svg = host?.querySelector('svg')
  if (!svg || !host || host.dataset.stale || !host.isConnected)
    throw new Error(tx('请先重新生成图表。', 'Generate the plot first.'))
  const file = await (format === 'svg' ? embeddedSVG(svg, signal) : renderPNG(svg, format, signal))
  signal?.throwIfAborted()
  if (!svg.isConnected || !host.contains(svg) || host.dataset.stale)
    throw new Error(tx('图表已变更，请重新导出。', 'The figure changed. Export it again.'))
  return file
}

export async function downloadImage(id: string, signal?: AbortSignal, format: ImageFormat = 300) {
  const file = await chartFile(id, format, signal)
  signal?.throwIfAborted()
  downloadFile(file, format === 'svg' ? 'psychpen.svg' : 'psychpen.png')
}
