import type { EChartsOption } from 'echarts'
import { VisualMapComponent } from 'echarts/components'
import { getInstanceByDom, use as registerCharts } from 'echarts/core'
import 'echarts-gl/lib/component/grid3D'
import 'echarts-gl/lib/chart/scatter3D'
import 'echarts-gl/lib/chart/bar3D'

import { chartFor, disposeChart } from '../../hooks/useChart'
import { tx } from '../../lib/locale'

registerCharts(VisualMapComponent)

const unsupported = () =>
  tx('当前浏览器或设备不支持 WebGL，无法生成三维图', '3D plots require WebGL support.')

export function prepare3DPlot(plotId: string, baseDistance: number) {
  const host = document.getElementById(plotId)
  if (!host) throw new Error(tx('无法找到图表容器', 'Plot area is unavailable'))
  // 在 echarts-gl 创建渲染循环之前检查，以免浏览器禁用硬件加速时每帧不断报错。
  if (!getInstanceByDom(host)) {
    const context = document.createElement('canvas').getContext('webgl')
    if (!context) throw new Error(unsupported())
    context.getExtension('WEBGL_lose_context')?.loseContext()
  }

  // 窄屏拉远观察距离，给三维坐标轴的刻度和标签留出空间。
  const width = host.clientWidth
  const distance = Math.min(400, Math.round(baseDistance * Math.max(1, 545 / width)))
  return {
    axisStyle: {
      nameLocation: 'middle',
      ...(width < 450 && { nameGap: 32, nameTextStyle: { fontSize: 13 } }),
    },
    viewControl: { distance },
    render: (option: EChartsOption) => {
      const chart = chartFor(host)
      host.dataset.webgl = 'true'
      try {
        chart.setOption(option, true)
        if (host.querySelector('.ecgl-nowebgl')) throw new Error(unsupported())
      } catch (error) {
        disposeChart(host)
        throw error
      }
    },
  }
}
