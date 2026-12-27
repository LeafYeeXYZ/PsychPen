import { useEffect } from 'react'

import { chartFor, useChartId } from '../../hooks/useChart'
import type { ReportChart } from '../../lib/calculates/analysisResult'
import { chartOptions } from '../../lib/publication/chart'
import { SaveImage } from './SaveImage'

export function ChartPanel({ chart }: { chart: ReportChart }) {
  const id = useChartId()
  useEffect(() => {
    const instance = chartFor(document.getElementById(id))
    instance.setOption(chartOptions(chart), true)
  }, [chart, id])
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <div id={id} className="min-h-44 flex-1" />
      <SaveImage plotId={id} />
    </div>
  )
}
