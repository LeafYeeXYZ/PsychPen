import {
  Download,
  Calculator,
  Copy,
  Square,
  FileSpreadsheet,
  ChartSpline,
  ChartNoAxesCombined,
  FileText,
  FilePenLine,
  History,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'

import { useAnalysisState } from '../../hooks/useAnalysis'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { STATISTICS_SUB_PAGES_LABELS as methods, useNav } from '../../hooks/useNav'
import { requestPlot } from '../../hooks/usePlotRequest'
import { useResultView } from '../../hooks/useResultView'
import { downloadFile, downloadReport } from '../../lib/download'
import { menuName } from '../../lib/menu'
import { linkedPlot, coefficientChart } from '../../lib/publication/linked'
import { isCurrent, type Entry } from '../../lib/records/archive'
import { notify } from '../controls/notify'
import { Popover } from '../controls/Overlays'
import { Activity, ResultHint } from './Activity'
import { ExpandResult } from './ExpandResult'
import { Result } from './Result'

const Posterior = lazy(() => import('../study/Posterior').then((m) => ({ default: m.Posterior })))
const RecordBook = lazy(() => import('./Records').then((m) => ({ default: m.RecordBook })))
const ChartPanel = lazy(() => import('./ReportChart').then((m) => ({ default: m.ChartPanel })))

export function ReportActions({ onCancel }: { onCancel?: () => void }) {
  const tr = useText()

  const report = useAnalysisState((s) => s.report)
  const method = useNav((s) =>
    s.activeMainPage === '工具' ? s.activeToolsViewSubPage : s.activeStatisticsViewSubPage,
  )
  async function copy() {
    try {
      await navigator.clipboard.writeText(report)
      notify.success(tr('已复制结果到剪贴板', 'Results copied'))
    } catch {
      notify.error(
        tr(
          '无法访问剪贴板，请允许复制或下载 Markdown 文件',
          'Allow clipboard access or download Markdown.',
        ),
      )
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
          {tr('取消计算', 'Cancel analysis')}
        </button>
      ) : (
        <button className="action-button primary" type="submit">
          <Calculator size={16} aria-hidden />
          {tr('计算', 'Calculate')}
        </button>
      )}
      <Popover
        content={
          <div className="max-w-60 text-sm">
            {tr(
              '复制或下载 Markdown。统计结果可通过「编排报告」导出 Word 或复制到电子表格',
              'Copy or download Markdown. Use Build report to export Word or copy tables to a spreadsheet.',
            )}
          </div>
        }
        tooltip
      >
        <button
          className="action-button"
          type="button"
          disabled={!report}
          onClick={() => void copy()}
        >
          <Copy size={16} aria-hidden />
          {tr('复制结果', 'Copy results')}
        </button>
      </Popover>
      <button
        type="button"
        className="action-button icon-only"
        aria-label={tr('下载 Markdown 结果', 'Download Markdown')}
        title={tr('下载 Markdown 结果', 'Download Markdown')}
        disabled={!report}
        onClick={() => downloadReport(menuName(method), report)}
      >
        <Download size={16} aria-hidden />
      </button>
    </div>
  )
}

function Elapsed({ startedAt, label }: { startedAt: number; label: string }) {
  const tr = useText()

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
      <span role="timer" aria-label={tr('已用时间', 'Elapsed time')}>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </span>
    </Activity>
  )
}

function PlotShortcut({ entry }: { entry: Entry }) {
  const tr = useText()
  const study = useData((s) => s.study)
  const shortcut = linkedPlot(entry)
  if (!shortcut || !isCurrent(entry, study)) return null
  const label = tr('绘制{0}', 'Draw {0}', menuName(shortcut.page))
  async function open() {
    try {
      const { plotSchema } = await import('../../lib/plots/schema')
      const { plotFields } = await import('../../lib/plots/fields')
      const data = useData.getState()
      if (!isCurrent(entry, data.study) || useAnalysisState.getState().recordId !== entry.id) return
      const spec = plotSchema.parse(shortcut)
      const fields = plotFields(spec, data.dataCols, data.dataRows)
      await requestPlot(spec.page, fields, new AbortController().signal)
    } catch (error) {
      if (useNav.getState().activeMainPage === '统计')
        notify.error(
          error instanceof Error ? error.message : tr('绘图失败', 'Could not draw the plot.'),
        )
    }
  }
  return (
    <button
      type="button"
      className="action-button"
      onClick={() => void open()}
      title={label}
      aria-label={label}
    >
      <ChartNoAxesCombined size={16} aria-hidden />
      <span>{menuName(shortcut.page)}</span>
    </button>
  )
}

export function Report() {
  const tr = useText()

  const report = useAnalysisState((s) => s.report)
  const chart = useAnalysisState((s) => s.chart)
  const attachment = useAnalysisState((s) => s.attachment)
  const scores = useNav((s) => s.activeStatisticsViewSubPage === methods.EFA)
  const fileLabel = scores
    ? tr('下载因子得分', 'Download factor scores')
    : tr('下载后验概率', 'Download posterior probabilities')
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
  const [panel, setPanel] = useState<'report' | 'chart' | 'coefficients'>('report')
  const coefficients = coefficientChart(current?.tables)
  const selected = panel === 'chart' ? chart : panel === 'coefficients' ? coefficients : undefined
  if (!selected && panel !== 'report') setPanel('report')
  return (
    <div
      className="component-result analysis-output"
      ref={ref}
      data-expanded={expanded}
      aria-busy={busy}
    >
      {(statistics || chart || report) && (
        <div className="report-bar">
          {!chart && !coefficients && (
            <h2>
              <FileText size={17} aria-hidden />
              {statistics ? tr('统计结果', 'Results') : tr('计算结果', 'Result')}
            </h2>
          )}
          {(chart || coefficients) && (
            <div
              className="panel-options"
              role="group"
              aria-label={tr('切换结果', 'Switch results')}
            >
              <button type="button" aria-pressed={!selected} onClick={() => setPanel('report')}>
                <FileText size={15} aria-hidden />
                {tr('统计报告', 'Report')}
              </button>
              {chart && (
                <button
                  type="button"
                  aria-pressed={panel === 'chart'}
                  onClick={() => setPanel('chart')}
                >
                  <ChartSpline size={15} aria-hidden />
                  {chart.title}
                </button>
              )}
              {coefficients && (
                <button
                  type="button"
                  aria-pressed={panel === 'coefficients'}
                  onClick={() => setPanel('coefficients')}
                >
                  <ChartNoAxesCombined size={15} aria-hidden />
                  {coefficients.title}
                </button>
              )}
            </div>
          )}
          <div className="report-actions">
            {statistics && current && !busy && <PlotShortcut entry={current} />}
            {attachment && (
              <button
                type="button"
                className="action-button"
                aria-haspopup={scores ? undefined : 'dialog'}
                title={fileLabel}
                aria-label={fileLabel}
                onClick={() =>
                  scores
                    ? downloadFile(
                        attachment,
                        tr('PsychPen - 因子得分.csv', 'PsychPen-factor-scores.csv'),
                      )
                    : setAlign(true)
                }
              >
                <FileSpreadsheet size={16} aria-hidden />
                <span>{fileLabel}</span>
              </button>
            )}
            {statistics && current && (
              <button
                type="button"
                className="action-button compose-current"
                title={tr('编排报告', 'Build report')}
                aria-label={tr('编排报告', 'Build report')}
                aria-haspopup="dialog"
                onClick={() => setOpen('compose')}
              >
                <FilePenLine size={16} aria-hidden />
                <span>{tr('编排报告', 'Build report')}</span>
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
                {tr('分析记录', 'Analysis history')} {count > 0 && <span>{count}</span>}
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
      {attachment && !scores && align && (
        <Suspense
          fallback={<Activity label={tr('正在准备后验表', 'Preparing posterior probabilities')} />}
        >
          <Posterior file={attachment} close={() => setAlign(false)} />
        </Suspense>
      )}
      {statistics && open && (
        <Suspense
          fallback={<Activity label={tr('正在读取分析记录', 'Loading analysis history')} />}
        >
          <RecordBook
            initial={open === 'compose' ? current : undefined}
            close={() => setOpen(undefined)}
          />
        </Suspense>
      )}
      <div className="report-body" data-output={Boolean(report || chart)}>
        {selected ? (
          <Suspense fallback={<Activity label={tr('正在加载图表', 'Loading chart')} />}>
            <ChartPanel chart={selected} />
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
