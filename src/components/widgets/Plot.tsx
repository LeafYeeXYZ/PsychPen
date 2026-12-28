import { ChartNoAxesCombined, Square } from 'lucide-react'

import { useText, useLanguage } from '../../hooks/useLanguage'
import { useNav } from '../../hooks/useNav'
import { useResultView } from '../../hooks/useResultView'
import { menuName } from '../../lib/menu'
import { Activity, ResultHint } from './Activity'
import { ExpandResult } from './ExpandResult'
import { SaveImage } from './SaveImage'

interface PlotProps {
  plotId: string
  rendered: boolean
  busy: boolean
  progress: string
  notice?: string
  cancel: () => void
}
export function PlotActions({ plotId, rendered, busy, cancel }: PlotProps) {
  const tr = useText()

  return (
    <div className="form-actions">
      {busy ? (
        <button
          type="button"
          className="action-button"
          onClick={(event) => {
            event.preventDefault()
            cancel()
          }}
        >
          <Square size={15} aria-hidden />
          {tr('取消绘图', 'Cancel plot')}
        </button>
      ) : (
        <button type="submit" className="action-button primary">
          <ChartNoAxesCombined size={16} aria-hidden />
          {tr('生成', 'Plot')}
        </button>
      )}
      <SaveImage plotId={plotId} disabled={!rendered || busy} />
    </div>
  )
}

export function Plot({ plotId, rendered, busy, progress, notice }: PlotProps) {
  const language = useLanguage()
  const title = useNav((s) => s.activePlotsViewSubPage)
  const { ref, expanded, toggle } = useResultView(busy, Boolean(rendered || notice))
  return (
    <div
      className="component-result plot-result"
      data-expanded={expanded}
      ref={ref}
      aria-busy={busy}
    >
      {rendered && !busy && (
        <div className="report-bar">
          <h2>
            <ChartNoAxesCombined size={17} aria-hidden />
            {menuName(title, language)}
          </h2>
          <div className="report-actions">
            {expanded && <SaveImage plotId={plotId} />}
            <ExpandResult expanded={expanded} toggle={toggle} />
          </div>
        </div>
      )}
      <div className="min-h-0 w-full flex-1 overflow-auto">
        <div id={plotId} className="h-full w-full" />
      </div>
      {busy ? (
        <Activity variant="overlay" label={progress} />
      ) : (
        !rendered && (
          <div className="plot-hint">
            <ResultHint plot notice={notice} />
          </div>
        )
      )}
    </div>
  )
}
