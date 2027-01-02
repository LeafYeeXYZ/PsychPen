import {
  Columns3,
  Download,
  Calculator,
  Copy,
  Square,
  FileSpreadsheet,
  ChartSpline,
  ChartNoAxesCombined,
  FileText,
  Table2,
} from 'lucide-react'
import {
  lazy,
  Suspense,
  use,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { useAnalysisState } from '../../hooks/useAnalysisState'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useNav, WorkspaceNav } from '../../hooks/useNav'
import { requestPlot } from '../../hooks/usePlotRequest'
import { useResultView } from '../../hooks/useResultView'
import type { DerivedColumn } from '../../lib/calculates/analysisResult'
import { downloadFile } from '../../lib/download'
import type { Translate } from '../../lib/locale'
import { menuName } from '../../lib/menu'
import { sheetText } from '../../lib/publication/book'
import { downloadReport } from '../../lib/publication/export'
import { linkedPlot, coefficientChart } from '../../lib/publication/linked'
import type { ResultTable } from '../../lib/publication/table'
import { isCurrent, type Entry } from '../../lib/records/report'
import { notify } from '../controls/notify'
import { Popover } from '../controls/Overlays'
import { usePopup } from '../controls/usePopup'
import { Activity, ResultHint } from './Activity'
import { ExpandResult } from './ExpandResult'
import { ReportButtons, ReportNotice } from './ReportButtons'
import { Result } from './Result'

const Posterior = lazy(() => import('../study/Posterior').then((m) => ({ default: m.Posterior })))
const ChartPanel = lazy(() => import('./ReportChart').then((m) => ({ default: m.ChartPanel })))

function DownloadResult() {
  const tr = useText()
  const nav = use(WorkspaceNav)
  const method =
    nav.activeMainPage === '工具' ? nav.activeToolsViewSubPage : nav.activeStatisticsViewSubPage
  const current = useDeferredValue(useAnalysisState())
  const label = tr('下载结果', 'Download results')
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [task, setTask] = useState<AbortController>()
  useEffect(() => () => task?.abort(), [task])
  const { anchor, panel } = usePopup(open, () => {
    if (document.getElementById(id)?.contains(document.activeElement)) trigger.current?.focus()
    setOpen(false)
  })
  useLayoutEffect(() => {
    if (open) panel.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [open, panel])
  if (open && !current.report) setOpen(false)
  async function download(format: 'md' | 'docx') {
    trigger.current?.focus()
    setOpen(false)
    const controller = new AbortController()
    setTask(controller)
    const done =
      format === 'docx' && notify.loading(tr('正在生成 Word 文件', 'Creating Word document'))
    try {
      await downloadReport(menuName(method), current, format, controller.signal)
    } catch (error) {
      if (!controller.signal.aborted)
        notify.error(error instanceof Error ? error.message : tr('导出失败', 'Export failed'))
    } finally {
      if (done) done()
      setTask(undefined)
    }
  }
  return (
    <div className="popover-host" ref={anchor}>
      <button
        ref={trigger}
        type="button"
        className="action-button icon-only"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={!current.report || !!task}
        onClick={() => setOpen(!open)}
      >
        <Download size={16} aria-hidden />
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          popover="manual"
          className="control-popup data-menu"
          role="group"
          aria-label={label}
        >
          {(['md', 'docx'] as const).map((format) => (
            <button
              key={format}
              type="button"
              onClick={() => void download(format)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
                event.preventDefault()
                panel.current?.querySelector<HTMLButtonElement>('button:not(:focus)')?.focus()
              }}
            >
              {format === 'md'
                ? tr('导出 Markdown', 'Export Markdown')
                : tr('导出 Word', 'Export Word')}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function ReportActions({ onCancel }: { onCancel?: () => void }) {
  const tr = useText()
  const report = useDeferredValue(useAnalysisState((s) => s.report))
  async function copy() {
    try {
      await navigator.clipboard.writeText(report)
      notify.success(tr('已复制结果到剪贴板', 'Results copied'))
    } catch {
      notify.error(
        tr(
          '无法访问剪贴板，请允许复制或下载结果',
          'Allow clipboard access or download the results.',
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
      <button
        className="action-button"
        type="button"
        disabled={!report}
        onClick={() => void copy()}
      >
        <Copy size={16} aria-hidden />
        {tr('复制结果', 'Copy results')}
      </button>
      <DownloadResult />
    </div>
  )
}

function CopyTables({ tables }: { tables: ResultTable[] }) {
  const tr = useText()
  const label = tr('复制表格', 'Copy table')
  async function copy(table: ResultTable, exact: boolean) {
    try {
      await navigator.clipboard.writeText(sheetText(table, exact))
      notify.success(
        exact
          ? tr(
              '已复制未舍入数值，区间上下限分列',
              'Copied full precision values with separate interval bounds.',
            )
          : tr('已复制表格', 'Table copied'),
      )
    } catch {
      notify.error(tr('无法访问剪贴板，请允许复制', 'Allow clipboard access to copy the table.'))
    }
  }
  return (
    <Popover
      content={
        <div className="copy-tables">
          {tables.map((table, i) => (
            <div key={i} role="group" aria-label={table.title}>
              <strong>{table.title}</strong>
              <button
                className="action-button"
                type="button"
                onClick={() => void copy(table, false)}
              >
                {tr('显示值', 'As displayed')}
              </button>
              <button
                className="action-button"
                type="button"
                onClick={() => void copy(table, true)}
              >
                {tr('未舍入值', 'Full precision')}
              </button>
            </div>
          ))}
        </div>
      }
    >
      <button type="button" className="action-button" title={label} aria-label={label}>
        <Table2 size={16} aria-hidden />
        <span>{label}</span>
      </button>
    </Popover>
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
      if (!isCurrent(entry, data.study) || useAnalysisState.getState().entry?.id !== entry.id)
        return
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

function detailDownload(method: Entry['method'] | undefined, tr: Translate) {
  switch (method) {
    case 'LATENT_PROFILE':
      return [tr('下载后验概率', 'Download posterior probabilities')]
    case 'EFA':
      return [
        tr('下载因子得分', 'Download factor scores'),
        tr('PsychPen - 因子得分.csv', 'PsychPen-factor-scores.csv'),
      ]
    case 'SCREENING':
      return [
        tr('下载筛查明细', 'Download screening details'),
        tr('PsychPen - 筛查明细.csv', 'PsychPen-screening.csv'),
      ]
    case 'MISSING_DATA':
      return [
        tr('下载缺失明细', 'Download missing data details'),
        tr('PsychPen - 缺失明细.csv', 'PsychPen-missing-data.csv'),
      ]
    case 'OUTLIERS':
      return [
        tr('下载异常值明细', 'Download outlier details'),
        tr('PsychPen - 异常值明细.csv', 'PsychPen-outliers.csv'),
      ]
    default:
      return [tr('下载明细', 'Download details'), 'PsychPen.csv']
  }
}

function SaveVariables({ entry, columns }: { entry: Entry; columns: DerivedColumn[] }) {
  const tr = useText()
  const [saving, setSaving] = useState(false)
  const label = tr('保存为新变量', 'Save as variables')
  async function save() {
    setSaving(true)
    try {
      const names = await useData.getState().saveResults(entry, columns)
      notify.success(
        names.length > 4
          ? tr('已保存 {0} 个新变量', 'Saved {0} new variables', names.length)
          : tr('已保存新变量 {0}', 'Saved variables {0}', names.join(tr('、', ', '))),
      )
    } catch (error) {
      notify.error(
        error instanceof Error ? error.message : tr('保存失败', 'Could not save variables'),
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <button
      type="button"
      className="action-button"
      title={label}
      aria-label={label}
      disabled={saving}
      onClick={() => void save()}
    >
      <Columns3 size={16} aria-hidden />
      <span>{label}</span>
    </button>
  )
}

export function Report({ chartControls }: { chartControls?: ReactNode } = {}) {
  const tr = useText()

  // Keep results visible until the next workspace is ready.
  const {
    report,
    chart,
    attachment,
    notice,
    derived,
    entry: current,
    calculation,
    tables,
  } = useDeferredValue(useAnalysisState())
  const nav = use(WorkspaceNav)
  const posterior = current?.method === 'LATENT_PROFILE'
  const [fileLabel, fileName] = detailDownload(current?.method, tr)
  const busy = typeof notice === 'object'
  const { ref, expanded, toggle } = useResultView(
    busy,
    Boolean(report || typeof notice === 'string'),
  )
  const statistics = nav.activeMainPage === '统计'
  const item = statistics ? current : calculation
  const [align, setAlign] = useState(false)
  const [panel, setPanel] = useState<'report' | 'chart' | 'secondary'>('report')
  const secondary = chart?.companion ?? coefficientChart(current?.tables)
  const selected = panel === 'chart' ? chart : panel === 'secondary' ? secondary : undefined
  if (!(busy && chartControls) && !selected && panel !== 'report') setPanel('report')
  return (
    <div
      className="component-result analysis-output"
      ref={ref}
      data-expanded={expanded}
      aria-busy={busy}
    >
      <div className="report-bar">
        {!chart && !secondary && (
          <h2>
            <FileText size={17} aria-hidden />
            {statistics ? tr('统计结果', 'Results') : tr('计算结果', 'Result')}
          </h2>
        )}
        {(chart || secondary) && (
          <div className="panel-options" role="group" aria-label={tr('切换结果', 'Switch results')}>
            <button type="button" aria-pressed={!selected} onClick={() => setPanel('report')}>
              <FileText size={15} aria-hidden />
              {tr('统计结果', 'Results')}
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
            {secondary && (
              <button
                type="button"
                aria-pressed={panel === 'secondary'}
                onClick={() => setPanel('secondary')}
              >
                <ChartNoAxesCombined size={15} aria-hidden />
                {secondary.title}
              </button>
            )}
          </div>
        )}
        <div className="report-actions">
          {statistics && current && !busy && <PlotShortcut entry={current} />}
          {statistics && current && derived && <SaveVariables entry={current} columns={derived} />}
          {attachment && (
            <button
              type="button"
              className="action-button detail-download"
              aria-haspopup={posterior ? 'dialog' : undefined}
              title={fileLabel}
              aria-label={fileLabel}
              onClick={() => (posterior ? setAlign(true) : downloadFile(attachment, fileName))}
            >
              <FileSpreadsheet size={16} aria-hidden />
              <span>{fileLabel}</span>
            </button>
          )}
          {!!tables?.length && !selected && <CopyTables tables={tables} />}
          <ReportButtons item={item} />
          {report && <ExpandResult expanded={expanded} toggle={toggle} />}
        </div>
      </div>
      <ReportNotice />
      {attachment && posterior && align && (
        <Suspense
          fallback={<Activity label={tr('正在准备后验表', 'Preparing posterior probabilities')} />}
        >
          <Posterior file={attachment} close={() => setAlign(false)} />
        </Suspense>
      )}
      <div className="report-body" data-output={Boolean(report || chart)}>
        {selected ? (
          <Suspense fallback={<Activity label={tr('正在加载图表', 'Loading chart')} />}>
            <ChartPanel chart={selected}>
              {selected === chart && chart?.dendrogram && chartControls}
            </ChartPanel>
          </Suspense>
        ) : report ? (
          <Result result={report} />
        ) : typeof notice === 'object' ? (
          <Elapsed {...notice} />
        ) : (
          <ResultHint notice={notice} />
        )}
      </div>
    </div>
  )
}
