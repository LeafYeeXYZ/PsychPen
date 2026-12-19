import { getInstanceByDom } from 'echarts/core'
/**
 * 把当前 echarts 图表保存为图片
 */
export function downloadImage(id: string) {
  const host = document.getElementById(id)
  const ele = host?.firstChild
  if (!(ele instanceof HTMLElement)) {
    throw new Error('图表元素不存在')
  }
  let url: string
  if (ele instanceof HTMLCanvasElement) {
    url = ele.toDataURL('image/png')
  } else {
    const chart = host && getInstanceByDom(host)
    if (!chart) throw new Error('图表尚未生成')
    // 高于设备像素比时 zrender 只重绘二维元素，三维图要保留 WebGL 图层。
    const grid = chart.getOption().grid3D
    const pixelRatio = Array.isArray(grid) && grid.length ? chart.getDevicePixelRatio() : 2
    url = chart.getDataURL({ type: 'png', pixelRatio })
  }
  const a = document.createElement('a')
  a.href = url
  a.download = 'psychpen.png'
  a.click()
}
