import { chartFor } from '../../hooks/useChart'
import type { ReportChart } from '../calculates/analysisResult'
import { chartOptions } from './chart'

export function printChart(spec: ReportChart) {
  const node = document.createElement('div')
  node.style.cssText =
    'position:fixed;left:-2000px;top:0;width:960px;height:540px;pointer-events:none'
  node.setAttribute('aria-hidden', 'true')
  document.body.append(node)
  try {
    const instance = chartFor(node, false)
    try {
      instance.setOption(chartOptions(spec, true), true)
      return instance.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff' })
    } finally {
      instance.dispose()
    }
  } finally {
    node.remove()
  }
}
