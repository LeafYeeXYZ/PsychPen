import type { ReportChart } from '../calculates/analysisResult'

export function chartOptions(chart: ReportChart, print = false) {
  const scatter = chart.series.some((series) => series.scatter)
  return {
    animation: false,
    backgroundColor: print ? '#fff' : undefined,
    aria: { enabled: true },
    legend: { show: !scatter, type: print ? 'plain' : 'scroll', top: 0, left: 0, right: 0 },
    tooltip: { trigger: scatter ? 'item' : 'axis', renderMode: 'richText', confine: true },
    grid: {
      left: 50,
      right: 24,
      top: scatter ? 18 : print ? Math.min(170, 40 + 18 * Math.ceil(chart.series.length / 4)) : 52,
      bottom: 64,
    },
    xAxis: {
      type: chart.categories ? 'category' : 'value',
      name: chart.x,
      nameLocation: 'middle',
      nameGap: 36,
      data: chart.categories,
      scale: true,
      boundaryGap: false,
      axisLabel: { hideOverlap: true, overflow: 'truncate', width: 95 },
    },
    yAxis: { type: 'value', name: chart.y, nameLocation: 'middle', nameGap: 38, scale: true },
    series: chart.series.map(({ name, data, scatter: points }, i) => ({
      type: points ? 'scatter' : 'line',
      name,
      data,
      symbolSize: points ? 5 : 7,
      symbol: ['circle', 'rect', 'triangle', 'diamond'][i % 4],
      lineStyle: { type: i % 2 ? 'dashed' : 'solid' },
    })),
  }
}
