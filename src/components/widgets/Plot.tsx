import { ChartNoAxesCombined, Download, Square } from 'lucide-react'

import { useResultView } from '../../hooks/useResultView'
import { useStates } from '../../hooks/useStates'
import { downloadImage } from '../../lib/downloadImage'
import { Activity, ResultHint } from './Activity'

interface PlotProps {
  plotId: string
  rendered: boolean
  busy: boolean
  progress: string
  notice?: string
  cancel: () => void
}
export function PlotActions({ plotId, rendered, busy, cancel }: PlotProps) {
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
      <button type="button" className="action-button" disabled={!rendered || busy} onClick={save}>
        <Download size={16} aria-hidden />
        保存图片
      </button>
    </div>
  )
}

export function Plot({ plotId, rendered, busy, progress, notice }: PlotProps) {
  const resultRef = useResultView(busy, Boolean(rendered || notice))
  return (
    <div className="component-result" ref={resultRef} aria-busy={busy}>
      <div className="h-full w-full overflow-auto">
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
