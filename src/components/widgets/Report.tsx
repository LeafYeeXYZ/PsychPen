import { Popover } from 'antd'
import {
  Download,
  Calculator,
  Copy,
  Square,
  FileSpreadsheet,
  ChartSpline,
  FileText,
  FilePenLine,
  History,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'

import { useAnalysisState } from '../../hooks/useAnalysis'
import { useData } from '../../hooks/useData'
import { useNav } from '../../hooks/useNav'
import { useResultView } from '../../hooks/useResultView'
import { useStates } from '../../hooks/useStates'
import { downloadReport } from '../../lib/download'
import { Activity, ResultHint } from './Activity'
import { ExpandResult } from './ExpandResult'
import { Result } from './Result'

const Posterior = lazy(() => import('../study/Posterior').then((m) => ({ default: m.Posterior })))
const RecordBook = lazy(() => import('./Records').then((m) => ({ default: m.RecordBook })))
const ChartPanel = lazy(() => import('./ReportChart').then((m) => ({ default: m.ChartPanel })))

export function ReportActions({ onCancel }: { onCancel?: () => void }) {
  const report = useAnalysisState((s) => s.report)
  const message = useStates((s) => s.messageApi)
  const method = useNav((s) =>
    s.activeMainPage === '工具' ? s.activeToolsViewSubPage : s.activeStatisticsViewSubPage,
  )
  async function copy() {
    try {
      await navigator.clipboard.writeText(report)
      message?.success('已复制结果到剪贴板')
    } catch {
      message?.error('无法访问剪贴板，请允许复制或下载 Markdown 文件')
    }
  }
  return (
    <div className="form-actions">
      {onCancel ? (
        <button
          className="action-button"
          type="button"
          onClick={(event) => {
            event.preventDefault()
            onCancel()
          }}
        >
          <Square size={15} aria-hidden />
          取消计算
        </button>
      ) : (
        <button className="action-button primary" type="submit">
          <Calculator size={16} aria-hidden />
          计算
        </button>
      )}
      <Popover
        content={
          <div className="max-w-60 text-sm">
            复制或下载 Markdown。统计结果可通过「编排报告」导出 Word 或复制到电子表格
          </div>
        }
        trigger={['hover', 'focus']}
      >
        <button
          className="action-button"
          type="button"
          disabled={!report}
          onClick={() => void copy()}
        >
          <Copy size={16} aria-hidden />
          复制结果
        </button>
      </Popover>
      <button
        type="button"
        className="action-button icon-only"
        aria-label="下载 Markdown 结果"
        title="下载 Markdown 结果"
        disabled={!report}
        onClick={() => downloadReport(method, report)}
      >
        <Download size={16} aria-hidden />
      </button>
    </div>
  )
}

function Elapsed({ startedAt, label }: { startedAt: number; label: string }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const interval = setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    )
    return () => clearInterval(interval)
  }, [startedAt])
  return (
    <Activity label={label}>
      <span role="timer" aria-label="已用时间">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </span>
    </Activity>
  )
}

export function Report() {
  const report = useAnalysisState((s) => s.report)
  const chart = useAnalysisState((s) => s.chart)
  const attachment = useAnalysisState((s) => s.attachment)
  const notice = useAnalysisState((s) => s.notice)
  const busy = typeof notice === 'object'
  const { ref, expanded, toggle } = useResultView(
    busy,
    Boolean(report || typeof notice === 'string'),
  )
  const statistics = useNav((s) => s.activeMainPage === '统计')
  const count = useData((s) => s.records.length)
  const warning = useData((s) => s.archiveNotice)
  const [align, setAlign] = useState(false)
  const recordId = useAnalysisState((s) => s.recordId)
  const current = useData((s) =>
    recordId ? s.records.find((entry) => entry.id === recordId) : undefined,
  )
  const [open, setOpen] = useState<'list' | 'compose'>()
  const [showChart, setShowChart] = useState(false)
  if (!chart && showChart) setShowChart(false)
  return (
    <div
      className="component-result analysis-output"
      ref={ref}
      data-expanded={expanded}
      aria-busy={busy}
    >
      {(statistics || chart || report) && (
        <div className="report-bar">
          {!chart && (
            <h2>
              <FileText size={17} aria-hidden />
              {statistics ? '统计结果' : '计算结果'}
            </h2>
          )}
          {chart && (
            <div className="panel-options" role="group" aria-label="切换结果">
              <button type="button" aria-pressed={!showChart} onClick={() => setShowChart(false)}>
                <FileText size={15} aria-hidden />
                统计报告
              </button>
              <button type="button" aria-pressed={showChart} onClick={() => setShowChart(true)}>
                <ChartSpline size={15} aria-hidden />
                {chart.title}
              </button>
            </div>
          )}
          <div className="report-actions">
            {attachment && (
              <button
                type="button"
                className="action-button"
                aria-haspopup="dialog"
                title="下载后验概率"
                aria-label="下载后验概率"
                onClick={() => setAlign(true)}
              >
                <FileSpreadsheet size={16} aria-hidden />
                <span>下载后验概率</span>
              </button>
            )}
            {statistics && current && (
              <button
                type="button"
                className="action-button compose-current"
                title="编排报告"
                aria-label="编排报告"
                aria-haspopup="dialog"
                onClick={() => setOpen('compose')}
              >
                <FilePenLine size={16} aria-hidden />
                <span>编排报告</span>
              </button>
            )}
            {statistics && (
              <button
                type="button"
                className="action-button record-toggle"
                disabled={busy}
                onClick={() => setOpen('list')}
                aria-haspopup="dialog"
              >
                <History size={16} aria-hidden />
                分析记录 {count > 0 && <span>{count}</span>}
              </button>
            )}
            {report && <ExpandResult expanded={expanded} toggle={toggle} />}
          </div>
        </div>
      )}
      {statistics && warning && (
        <p className="sheet-warning" role="status">
          {warning}
        </p>
      )}
      {attachment && align && (
        <Suspense fallback={<Activity label="正在准备后验表" />}>
          <Posterior file={attachment} close={() => setAlign(false)} />
        </Suspense>
      )}
      {statistics && open && (
        <Suspense fallback={<Activity label="正在读取分析记录" />}>
          <RecordBook
            initial={open === 'compose' ? current : undefined}
            close={() => setOpen(undefined)}
          />
        </Suspense>
      )}
      <div className="report-body" data-output={Boolean(report || chart)}>
        {chart && showChart ? (
          <Suspense fallback={<Activity label="正在加载图表" />}>
            <ChartPanel chart={chart} />
          </Suspense>
        ) : report ? (
          <div className="min-h-0 w-full flex-1">
            <Result result={report} />
          </div>
        ) : typeof notice === 'object' ? (
          <Elapsed {...notice} />
        ) : (
          <ResultHint notice={notice} />
        )}
      </div>
    </div>
  )
}
