import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import type { SavedPlot } from '../../hooks/usePlotDrafts'
import { generateFigure } from '../../lib/plots/generate'
import type { Figure } from '../../lib/plots/paper'
import { Activity } from '../widgets/Activity'
import { ChartPanel } from '../widgets/ReportChart'

export default function PlotPreview({ item }: { item: SavedPlot }) {
  const tr = useText()
  const revision = useData((s) => s.revision)
  const [figure, show] = useState<Figure>()
  const [error, tell] = useState('')
  const { spec, revision: origin } = item
  useEffect(() => {
    if (revision !== origin) return
    const controller = new AbortController()
    const { dataRows: rows, dataCols: cols } = useData.getState()
    void generateFigure({ spec, rows, cols }, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) show(result)
      },
      (reason) => {
        if (!controller.signal.aborted)
          tell(reason instanceof Error ? reason.message : String(reason))
      },
    )
    return () => controller.abort()
  }, [spec, revision, origin])
  if (origin !== revision)
    return <p role="alert">{tr('数据已变更，请重新绘图。', 'Data changed. Redraw the plot.')}</p>
  if (error) return <p role="alert">{error}</p>
  return figure ? (
    <ChartPanel chart={figure} />
  ) : (
    <Activity label={tr('正在生成插图', 'Drawing figure')} />
  )
}
