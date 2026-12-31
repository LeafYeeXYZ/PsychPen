import { ChartNoAxesCombined, Square, Undo2 } from 'lucide-react'
import { use } from 'react'

import { useText, useLanguage } from '../../hooks/useLanguage'
import { WorkspaceNav } from '../../hooks/useNav'
import type { usePlot } from '../../hooks/usePlot'
import { useResultView } from '../../hooks/useResultView'
import { menuName } from '../../lib/menu'
import { Activity, ResultHint } from './Activity'
import { ExpandResult } from './ExpandResult'
import { FigureView } from './FigureView'
import { ReportButtons, ReportNotice } from './ReportButtons'
import { SaveImage } from './SaveImage'

type PlotProps = ReturnType<typeof usePlot>['plot']
export function PlotActions({ plotId, item, busy, stale, cancel }: PlotProps) {
  const tr = useText()
  return (
    <div className="form-actions plot-actions">
      {busy ? (
        <button type="button" className="action-button" onClick={cancel}>
          <Square size={15} aria-hidden />
          {tr('取消绘图', 'Cancel plot')}
        </button>
      ) : (
        <button type="submit" className="action-button primary">
          <ChartNoAxesCombined size={16} aria-hidden />
          {tr('生成', 'Plot')}
        </button>
      )}
      <SaveImage plotId={plotId} disabled={!item || stale} />
    </div>
  )
}

export function Plot({ plotId, item, busy, stale, undo, progress, notice }: PlotProps) {
  const tr = useText()
  const language = useLanguage()
  const figure = item?.figure
  const title = use(WorkspaceNav).activePlotsViewSubPage
  const { ref, expanded, toggle } = useResultView(busy, Boolean(figure || notice))
  return (
    <div
      className="component-result plot-result"
      data-expanded={expanded}
      ref={ref}
      aria-busy={busy}
    >
      <div className="report-bar">
        <h2>
          <ChartNoAxesCombined size={17} aria-hidden />
          {menuName(title, language)}
        </h2>
        <div className="report-actions">
          {expanded && <SaveImage plotId={plotId} disabled={stale} />}
          <ReportButtons item={stale ? undefined : item} />
          {figure && <ExpandResult expanded={expanded} toggle={toggle} />}
        </div>
      </div>
      <ReportNotice />
      {!busy && stale && (figure || undo) && (
        <div role="status" className="plot-warning">
          <span>
            {notice || tr('设置已变更，请重新生成图表。', 'Settings changed. Regenerate the plot.')}
          </span>
          {undo && (
            <button type="button" className="action-button" onClick={undo}>
              <Undo2 size={15} aria-hidden />
              {tr('撤销更改', 'Undo changes')}
            </button>
          )}
        </div>
      )}
      {figure && (
        <div className="figure-output">
          <FigureView figure={figure} id={plotId} stale={stale} />
        </div>
      )}
      {busy ? (
        <Activity variant="overlay" label={progress} />
      ) : (
        !figure &&
        !undo && (
          <div className="plot-hint">
            <ResultHint plot notice={notice} />
          </div>
        )
      )}
    </div>
  )
}
