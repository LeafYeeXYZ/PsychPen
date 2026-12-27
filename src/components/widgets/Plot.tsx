import { ChartNoAxesCombined, Download, Square } from 'lucide-react'

import { useNav } from '../../hooks/useNav'
import { useResultView } from '../../hooks/useResultView'
import { useStates } from '../../hooks/useStates'
import { downloadImage } from '../../lib/downloadImage'
import { Activity, ResultHint } from './Activity'
import { ExpandResult } from './ExpandResult'

interface PlotProps {
  plotId: string
  rendered: boolean
  busy: boolean
  progress: string
  notice?: string
  cancel: () => void
}
function SaveImage({ plotId, disabled }: { plotId: string; disabled?: boolean }) {
  const message = useStates((s) => s.messageApi)
  function save() {
    try {
      downloadImage(plotId)
      message?.success('图片保存成功')
    } catch (error) {
      message?.error(error instanceof Error ? error.message : '图片保存失败')
    }
  }
  return (
    <button type="button" className="action-button" disabled={disabled} onClick={save}>
      <Download size={16} aria-hidden />
      保存图片
    </button>
  )
}

export function PlotActions({ plotId, rendered, busy, cancel }: PlotProps) {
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
          取消绘图
        </button>
      ) : (
        <button type="submit" className="action-button primary">
          <ChartNoAxesCombined size={16} aria-hidden />
          生成
        </button>
      )}
      <SaveImage plotId={plotId} disabled={!rendered || busy} />
    </div>
  )
}

export function Plot({ plotId, rendered, busy, progress, notice }: PlotProps) {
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
            {title}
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
