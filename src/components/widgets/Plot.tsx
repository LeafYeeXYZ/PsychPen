import { ChartNoAxesCombined, ListPlus, Square, Undo2 } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'

import { useText, useLanguage } from '../../hooks/useLanguage'
import { useNav } from '../../hooks/useNav'
import type { usePlot } from '../../hooks/usePlot'
import { addPlot, useSavedPlots } from '../../hooks/usePlotDrafts'
import { useResultView } from '../../hooks/useResultView'
import { useStates } from '../../hooks/useStates'
import { menuName } from '../../lib/menu'
import { Activity, ResultHint } from './Activity'
import { ExpandResult } from './ExpandResult'
import { FigureView } from './FigureView'
import { SaveImage } from './SaveImage'

const RecordBook = lazy(() => import('./Records').then((m) => ({ default: m.RecordBook })))
type PlotProps = ReturnType<typeof usePlot>['plot']
export function PlotActions({ plotId, figure, busy, stale, cancel }: PlotProps) {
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
      <SaveImage plotId={plotId} disabled={!figure || stale} />
    </div>
  )
}

export function Plot({
  plotId,
  figure,
  spec,
  revision,
  busy,
  stale,
  undo,
  progress,
  notice,
}: PlotProps) {
  const tr = useText()
  const language = useLanguage()
  const count = useSavedPlots((s) => s.plots.length)
  const [open, setOpen] = useState(false)
  const title = useNav((s) => s.activePlotsViewSubPage)
  const message = useStates((s) => s.messageApi)
  const { ref, expanded, toggle } = useResultView(busy, Boolean(figure || notice))
  function add() {
    if (stale || !spec || !figure) return
    if (addPlot(spec, figure.title, revision))
      message?.success(tr('已加入本次报告编排。', 'Added to this report.'))
    else message?.info(tr('报告中已包含该图。', 'This figure is already in the report.'))
  }
  return (
    <div
      className="component-result plot-result"
      data-expanded={expanded}
      ref={ref}
      aria-busy={busy}
    >
      {(figure || count > 0) && (
        <div className="report-bar">
          <h2>
            <ChartNoAxesCombined size={17} aria-hidden />
            {menuName(title, language)}
          </h2>
          <div className="report-actions">
            {expanded && <SaveImage plotId={plotId} disabled={stale} />}
            {figure && (
              <button type="button" className="action-button" disabled={stale} onClick={add}>
                <ListPlus size={16} aria-hidden />
                {tr('加入报告', 'Add to report')}
              </button>
            )}
            {count > 0 && (
              <button
                type="button"
                className="action-button"
                aria-haspopup="dialog"
                onClick={() => setOpen(true)}
              >
                {tr('编排报告 ({0})', 'Build report ({0})', count)}
              </button>
            )}
            {figure && <ExpandResult expanded={expanded} toggle={toggle} />}
          </div>
        </div>
      )}
      {open && (
        <Suspense fallback={<Activity label={tr('正在加载', 'Loading')} />}>
          <RecordBook close={() => setOpen(false)} plotsOnly />
        </Suspense>
      )}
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
