import { BarChart, LineChart, ScatterChart } from 'echarts/charts'
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { getInstanceByDom, init, use as registerCharts } from 'echarts/core'
import { LabelLayout } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'
import { useId, useEffect } from 'react'

import { tx } from '../lib/locale'
import { observeSize } from '../lib/observeSize'
import { useStates } from './useStates'

registerCharts([
  BarChart,
  LineChart,
  ScatterChart,
  AriaComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  LabelLayout,
  CanvasRenderer,
])

function theme(dark: boolean) {
  const color = dark ? '#e2e8f0' : '#172554'
  const line = dark ? '#64748b' : '#94a3b8'
  const axis = {
    nameTextStyle: { color },
    axisLabel: { color },
    axisLine: { lineStyle: { color: line } },
    splitLine: { lineStyle: { color: dark ? '#334155' : '#dbe3f1' } },
  }
  return {
    darkMode: dark,
    backgroundColor: dark ? '#020617' : '#ffffff',
    textStyle: { color },
    color: dark
      ? ['#93c5fd', '#5eead4', '#f9a8d4', '#fcd34d', '#c4b5fd', '#a3e635', '#fdba74']
      : ['#2563eb', '#0d9488', '#db2777', '#d97706', '#7c3aed', '#65a30d', '#f97316'],
    legend: { textStyle: { color } },
    pie: { label: { color } },
    categoryAxis: axis,
    valueAxis: axis,
    parallelAxis: axis,
    // echarts-gl 按轴类型读取主题，同一张图可以同时有分类轴和数值轴。
    categoryAxis3D: axis,
    valueAxis3D: axis,
  }
}

export function useChartId() {
  const id = useId()
  useEffect(() => {
    const host = document.getElementById(id)
    if (!host) return
    return watchChart(host)
  }, [id])
  return id
}

export function watchChart(host: HTMLElement) {
  const stopObserving = observeSize(host, () => {
    const instance = getInstanceByDom(host)
    if (
      instance &&
      (instance.getWidth() !== host.clientWidth || instance.getHeight() !== host.clientHeight)
    )
      instance.resize()
  })
  const unsubscribe = useStates.subscribe(({ isDarkMode }, previous) => {
    if (previous.isDarkMode !== isDarkMode) getInstanceByDom(host)?.setTheme(theme(isDarkMode))
  })
  return () => {
    unsubscribe()
    stopObserving()
    disposeChart(host)
  }
}

export function disposeChart(host: HTMLElement) {
  // dispose 会先移除画布，提前保留引用，等渲染器释放纹理后再归还 WebGL 上下文。
  const canvases = host.dataset.webgl ? host.querySelectorAll('canvas') : []
  delete host.dataset.webgl
  try {
    getInstanceByDom(host)?.dispose()
  } finally {
    for (const canvas of canvases)
      canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

export function chartFor(host: HTMLElement | null, dark = useStates.getState().isDarkMode) {
  if (!host?.isConnected) throw new Error(tx('无法找到图表容器', 'Plot area is unavailable'))
  return getInstanceByDom(host) ?? init(host, theme(dark))
}
