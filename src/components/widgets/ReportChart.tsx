import { Download } from 'lucide-react'
import { useEffect } from 'react'

import { chartFor, useChartId } from '../../hooks/useChart'
import type { ReportChart } from '../../lib/calculates/analysisResult'
import { downloadImage } from '../../lib/downloadImage'
import { chartOptions } from '../../lib/publication/chart'

export function ChartPanel({ chart }: { chart: ReportChart }) {
  const id = useChartId()
  useEffect(() => {
    const instance = chartFor(document.getElementById(id))
    instance.setOption(chartOptions(chart), true)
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
