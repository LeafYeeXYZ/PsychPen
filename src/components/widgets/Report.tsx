import { Popover } from 'antd'
import {
  ArrowUpRight,
  Download,
  Calculator,
  Copy,
  Square,
  FileSpreadsheet,
  ChartSpline,
  FileText,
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
            复制或下载 Markdown，可粘贴到编辑器，也可以用{' '}
            <a
              href="https://github.com/LeafYeeXYZ/EasyPaper"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center"
            >
              EasyPaper
              <ArrowUpRight size={14} />
            </a>{' '}
            生成三线表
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
  const resultRef = useResultView(busy, Boolean(report || typeof notice === 'string'))
  const statistics = useNav((s) => s.activeMainPage === '统计')
  const count = useData((s) => s.records.length)
  const warning = useData((s) => s.archiveNotice)
  const [align, setAlign] = useState(false)
  const [open, setOpen] = useState(false)
  const [showChart, setShowChart] = useState(false)
  if (!chart && showChart) setShowChart(false)
  return (
    <div className="component-result analysis-output" ref={resultRef} aria-busy={busy}>
      {(statistics || chart) && (
        <div className="report-bar">
          {!chart && (
            <h2>
              <FileText size={17} aria-hidden />
              统计结果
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
          {attachment && (
            <button
              type="button"
              className="action-button"
              aria-haspopup="dialog"
              onClick={() => setAlign(true)}
            >
              <FileSpreadsheet size={16} aria-hidden />
              下载后验概率
            </button>
          )}
          {statistics && (
            <button
              type="button"
              className="action-button record-toggle"
              disabled={busy}
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
            >
              <History size={16} aria-hidden />
              分析记录 {count > 0 && <span>{count}</span>}
            </button>
          )}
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
          <RecordBook close={() => setOpen(false)} />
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
