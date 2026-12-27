import { Download } from 'lucide-react'
import { useEffect } from 'react'

import { chartFor, useChartId } from '../../hooks/useChart'
import type { ReportChart } from '../../lib/calculates/analysisResult'
import { downloadImage } from '../../lib/downloadImage'

export function ChartPanel({ chart }: { chart: ReportChart }) {
  const id = useChartId()
  useEffect(() => {
    const instance = chartFor(document.getElementById(id))
    const scatter = chart.series.some((series) => series.scatter)
    instance.setOption(
      {
        animation: false,
        aria: { enabled: true },
        legend: { show: !scatter, type: 'scroll', top: 0, left: 0, right: 0 },
        tooltip: { trigger: scatter ? 'item' : 'axis', renderMode: 'richText', confine: true },
        grid: { left: 50, right: 24, top: scatter ? 18 : 52, bottom: 64 },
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
      },
      true,
    )
  }, [chart, id])
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <div id={id} className="min-h-44 flex-1" />
      <button type="button" className="action-button self-end" onClick={() => downloadImage(id)}>
        <Download size={15} aria-hidden />
        保存图片
      </button>
    </div>
  )
}
