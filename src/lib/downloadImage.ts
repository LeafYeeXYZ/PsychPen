import { getInstanceByDom } from 'echarts/core'

import { downloadFile } from './download'
import { tx } from './locale'

export async function chartPNG(id: string) {
  const host = document.getElementById(id)
  const chart = host && getInstanceByDom(host)
  if (!host || !chart) throw new Error(tx('图表尚未生成', 'Generate a plot first'))
  // 超过设备像素比时 zrender 只重绘二维元素，三维图要保留 WebGL 图层。
  const pixelRatio = host.dataset.webgl ? chart.getDevicePixelRatio() : 2
  const canvas = chart.renderToCanvas({ pixelRatio })
  try {
    const file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!file?.size)
      throw new Error(
        tx(
          '图片生成失败，请缩小图表后重试',
          'Image export failed. Reduce the plot size and try again',
        ),
      )
    if (!host.isConnected || chart.isDisposed()) throw new Error(tx('图表已关闭', 'Plot closed'))
    return file
  } finally {
    // 只释放合成图片所用的临时画布。
    if (!canvas.isConnected) canvas.width = canvas.height = 0
  }
}

export async function downloadImage(id: string, signal?: AbortSignal) {
  const file = await chartPNG(id)
  signal?.throwIfAborted()
  downloadFile(file, 'psychpen.png')
}
