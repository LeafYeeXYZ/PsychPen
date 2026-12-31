import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ClipboardCopy,
  Download,
  FileText,
  Square,
  Table2,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import { removePlot, useSavedPlots } from '../../hooks/usePlotDrafts'
import {
  bookItemName,
  bookItems,
  checks,
  initialSettings,
  moveItem,
  sections,
  sheetText,
  type BookItem,
  type BookSettings,
} from '../../lib/publication/book'
import { generateBook, saveBook } from '../../lib/publication/export'
import { display, type ResultTable } from '../../lib/publication/table'
import {
  isCurrent,
  momentInput,
  recordColumns,
  sampleLabel,
  type Entry,
} from '../../lib/records/archive'
import { uiText } from '../../lib/uiText'
import { errorMessage, ResultGrid, StudySelect } from '../study/shared'
import { Activity } from '../widgets/Activity'
import { Result } from '../widgets/Result'
import { useNarrowSheet } from '../widgets/SheetDialog'

const PlotPreview = lazy(() => import('./PlotPreview'))
const ChartPanel = lazy(() =>
  import('../widgets/ReportChart').then((m) => ({ default: m.ChartPanel })),
)

function TablePreview({ table, settings }: { table: ResultTable; settings: BookSettings }) {
  const tr = useText()

  const [status, tell] = useState('')
  async function copy(exact: boolean) {
    try {
      await navigator.clipboard.writeText(sheetText(table, settings, exact))
      tell(
        exact
          ? tr(
              '已复制未取整数值，区间上下限分列',
              'Copied full precision values with separate interval bounds.',
            )
          : tr(
              '已按预览格式复制，可粘贴到电子表格',
              'Copied the formatted table for pasting into a spreadsheet.',
            ),
      )
    } catch {
      tell(
        tr('无法访问剪贴板，请允许复制或下载文件', 'Allow clipboard access or download the file.'),
      )
    }
  }
  return (
    <>
      <ResultGrid
        head={table.headers}
        total={table.rows.length}
        row={(i) => table.rows[i].map((cell) => display(cell, settings))}
      />
      <div className="sheet-actions book-copy">
        <button type="button" className="action-button" onClick={() => void copy(false)}>
          <ClipboardCopy size={14} /> {tr('复制表格', 'Copy table')}
        </button>
        <button type="button" className="action-button" onClick={() => void copy(true)}>
          <Table2 size={14} /> {tr('复制未取整数值', 'Copy full precision')}
        </button>
        <span role="status">{status}</span>
      </div>
    </>
  )
}

export default function Builder({ entries, back }: { entries: Entry[]; back: () => void }) {
  const tr = useText()
  const language = useLanguage()
  const kinds = {
    table: tr('表格', 'Table'),
    chart: tr('插图', 'Figure'),
    plot: tr('独立绘图', 'Standalone figure'),
    original: tr('整份报告', 'Full report'),
  }
  const tabs = {
    图表: tr('图表', 'Contents'),
    编辑: tr('编辑', 'Edit'),
    预览: tr('预览', 'Preview'),
  }

  const narrow = useNarrowSheet()
  const [mode, setMode] = useState<'图表' | '编辑' | '预览'>('预览')
  const study = useData((s) => s.study)
  const [items, setItems] = useState(() => bookItems(entries, useSavedPlots.getState().plots))
  const [key, select] = useState(items[0].key)
  const [settings, set] = useState({ ...initialSettings, title: '' })
  const [progress, update] = useState('')
  const [message, tell] = useState('')
  const operation = useRef<AbortController | null>(null)
  const editor = useRef<HTMLDivElement>(null)
  const prefix = useId()
  const position = items.findIndex((item) => item.key === key)
  const item = items[position]
  const { source } = item
  const warnings = useMemo(() => checks(items, study), [items, study])
  const content = useMemo(() => sections(items, settings, study), [items, settings, study])
  const active = content.find((s) => s.item.key === key)
  const busy = !!progress

  useEffect(() => {
    const cancel = () => operation.current?.abort()
    window.addEventListener('pagehide', cancel)
    return () => {
      window.removeEventListener('pagehide', cancel)
      cancel()
    }
  }, [])

  function edit(target: BookItem, change: Partial<Pick<BookItem, 'title' | 'note' | 'included'>>) {
    setItems(items.map((v) => (v === target ? { ...v, ...change } : v)))
  }
  useEffect(() => {
    if (narrow && mode !== '图表') return
    document.getElementById(prefix + position)?.scrollIntoView({ block: 'nearest' })
  }, [prefix, position, mode, narrow])
  function changeMode(next: typeof mode) {
    setMode(next)
    if (editor.current) editor.current.scrollTop = 0
  }
  function shift(offset: number) {
    setItems(moveItem(items, key, position + offset))
  }
  async function download(kind: 'md' | 'docx') {
    if (operation.current || !content.length) return
    const controller = new AbortController()
    operation.current = controller
    tell('')
    update(tr('正在整理报告', 'Preparing report'))
    try {
      const { revision, dataRows, dataCols } = useData.getState()
      const result = await generateBook(content, settings, kind, controller.signal, update, {
        revision,
        dataRows,
        dataCols,
      })
      if (revision !== useData.getState().revision && content.some((s) => s.item.kind === 'plot'))
        throw new Error(tr('数据已更改，请重新编排报告。', 'Data changed. Rebuild the report.'))
      controller.signal.throwIfAborted()
      saveBook(result, settings.title, kind)
    } catch (e) {
      tell(
        controller.signal.aborted ? tr('已取消导出', 'Export canceled') : uiText(errorMessage(e)),
      )
    } finally {
      controller.abort()
      operation.current = null
      update('')
    }
  }
  return (
    <>
      <div className="book-bar sheet-actions">
        <button
          type="button"
          className="action-button"
          aria-label={tr('返回记录', 'Back to history')}
          title={tr('返回记录', 'Back to history')}
          disabled={busy}
          onClick={back}
        >
          <ArrowLeft size={16} /> {!narrow && tr('返回记录', 'Back to history')}
        </button>
        {!narrow && (
          <span>
            {tr(
              '{0} 条记录 · 已选 {1} / {2} 项',
              'Records: {0} · Selected: {1} of {2}',
              entries.length,
              content.length,
              items.length,
            )}
          </span>
        )}
        {busy ? (
          <>
            <Activity variant="inline" label={progress} />
            <button
              type="button"
              className="action-button"
              onClick={() => operation.current?.abort()}
            >
              <Square size={14} /> {tr('取消导出', 'Cancel export')}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="action-button"
              disabled={!content.length}
              onClick={() => void download('md')}
            >
              <FileText size={15} /> Markdown
            </button>
            <button
              type="button"
              className="action-button primary"
              disabled={!content.length}
              onClick={() => void download('docx')}
            >
              <Download size={15} /> {tr('导出 Word', 'Export Word')}
            </button>
          </>
        )}
      </div>
      {message && (
        <p className="sheet-warning" role="alert">
          {message}
        </p>
      )}
      {narrow && (
        <div
          role="group"
          aria-label={tr('编排视图', 'Report view')}
          className="panel-options book-tabs"
        >
          {(['图表', '编辑', '预览'] as const).map((tab) => (
            <button
              type="button"
              key={tab}
              aria-pressed={mode === tab}
              onClick={() => changeMode(tab)}
            >
              {tabs[tab]}
              {tab === '图表' && ` ${content.length}/${items.length}`}
            </button>
          ))}
        </div>
      )}
      <fieldset
        className="record-split book-body"
        data-mode={narrow ? mode : undefined}
        disabled={busy}
      >
        <div className="record-index">
          <label className="record-check">
            <input
              type="checkbox"
              checked={content.length === items.length}
              onChange={(e) => setItems(items.map((v) => ({ ...v, included: e.target.checked })))}
            />
            {tr('全选 · 图表顺序', 'Select all · Output order')}
          </label>
          {items.map((v, i) => (
            <div key={v.key} className="record-item" data-active={key === v.key} id={prefix + i}>
              <input
                type="checkbox"
                aria-label={tr('纳入第 {0} 项 {1}', 'Include item {0} · {1}', i + 1, v.title)}
                checked={v.included}
                onChange={(e) => edit(v, { included: e.target.checked })}
              />
              <button
                type="button"
                aria-current={key === v.key}
                onClick={() => {
                  select(v.key)
                  changeMode('预览')
                }}
              >
                <strong>
                  {i + 1}　{v.title.trim() || bookItemName(v)}
                </strong>
                <span>{recordColumns(v.source).join(tr('、', ', ')) || bookItemName(v)}</span>
                <small>
                  {kinds[v.kind]} ·{' '}
                  {isCurrent(v.source, study) ? tr('当前', 'Current') : tr('历史', 'Historical')} ·{' '}
                  {sampleLabel(v.source)}
                </small>
              </button>
            </div>
          ))}
        </div>
        <div ref={editor} className="book-editor">
          <div className="book-form">
            <label>
              {tr('报告标题', 'Report title')}
              <input
                maxLength={160}
                value={settings.title}
                placeholder={tr('统计分析报告', 'Statistical report')}
                onChange={(e) => set({ ...settings, title: e.target.value })}
              />
            </label>
            <StudySelect<number>
              title={tr('小数位', 'Decimals')}
              value={settings.digits}
              disabled={busy}
              set={(digits) => set({ ...settings, digits })}
              choices={[2, 3, 4, 5, 6].map((n) => [n, String(n)])}
            />
          </div>
          <div className="book-options">
            <label>
              <input
                type="checkbox"
                checked={settings.stars}
                onChange={(e) => set({ ...settings, stars: e.target.checked })}
              />
              {tr('显著性星号', 'Significance stars')}
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.provenance}
                onChange={(e) => set({ ...settings, provenance: e.target.checked })}
              />
              {tr('标注分析来源', 'Show analysis details')}
            </label>
            <details>
              <summary>
                {tr('文末说明', 'End note')}
                {settings.note.trim() && tr(' · 已填写', ' · Added')}
              </summary>
              <textarea
                aria-label={tr('文末说明', 'End note')}
                rows={2}
                maxLength={2500}
                value={settings.note}
                onChange={(e) => set({ ...settings, note: e.target.value })}
              />
            </details>
          </div>
          {warnings.length > 0 && (
            <p role="status" className="book-review">
              {tr('请核对', 'Review')}　{warnings.join(' · ')}
            </p>
          )}
          <div className="sheet-actions book-order">
            <strong>
              {tr('第 {0} 项 · {1}', 'Item {0} · {1}', position + 1, kinds[item.kind])}
            </strong>
            <button
              type="button"
              className="action-button"
              disabled={!position}
              onClick={() => shift(-1)}
            >
              <ArrowUp size={14} /> {tr('上移', 'Move up')}
            </button>
            <button
              type="button"
              className="action-button"
              disabled={position === items.length - 1}
              onClick={() => shift(1)}
            >
              <ArrowDown size={14} /> {tr('下移', 'Move down')}
            </button>
          </div>
          {item.kind === 'plot' && (
            <button
              type="button"
              className="action-button"
              onClick={() => {
                removePlot(item.key)
                const remaining = items.filter((v) => v.key !== item.key)
                if (!remaining.length) {
                  back()
                  return
                }
                setItems(remaining)
                select(remaining[Math.min(position, remaining.length - 1)].key)
              }}
            >
              {tr('从报告中移除此图', 'Remove figure from report')}
            </button>
          )}
          <p className="book-info">
            {bookItemName(item)} · {new Date(source.created).toLocaleString(language)} ·{' '}
            {momentInput(source) ? (
              sampleLabel(source)
            ) : (
              <>
                {source.recipe.filter
                  ? tr('筛选 {0}', 'Filter: {0}', source.recipe.filter)
                  : tr('未筛选', 'Unfiltered')}{' '}
                · {sampleLabel(source)}
              </>
            )}
          </p>
          <label>
            {tr('本项标题', 'Item title')}
            <input
              maxLength={160}
              placeholder={bookItemName(item)}
              value={item.title}
              onChange={(e) => edit(item, { title: e.target.value })}
            />
          </label>
          <label>
            {tr('本项注释', 'Item note')}
            <input
              maxLength={1500}
              value={item.note}
              placeholder={tr(
                '可补充筛选条件、计分或样本差异',
                'Add filters, scoring rules or sample differences',
              )}
              onChange={(e) => edit(item, { note: e.target.value })}
            />
          </label>
          {(!narrow || mode === '预览') && (
            <>
              <h3>
                {active?.caption ??
                  tr('本项未勾选，导出时将跳过', 'This item is excluded from the export.')}
              </h3>
              {item.kind === 'table' ? (
                <TablePreview key={key} table={item.table} settings={settings} />
              ) : item.kind === 'chart' || item.kind === 'plot' ? (
                <div className="book-chart">
                  <Suspense
                    fallback={<Activity label={tr('正在生成图表预览', 'Creating chart preview')} />}
                  >
                    {item.kind === 'plot' ? (
                      <PlotPreview key={item.key} item={item} />
                    ) : (
                      <ChartPanel chart={item.chart} />
                    )}
                  </Suspense>
                </div>
              ) : (
                <div className="book-original">
                  <Result result={item.source.report} title={tr('原始报告', 'Original report')} />
                </div>
              )}
              {!!active?.notes.length && (
                <p className="book-notes">
                  {tr('注', 'Note.')}　{active.notes.join(' ')}
                </p>
              )}
            </>
          )}
        </div>
      </fieldset>
      <p className="sheet-foot">
        {tr(
          '点标题可排序或加注。p 值至少保留三位，星号按原值判定。请在退出前导出',
          'Select a title to reorder or annotate it. P values keep at least three decimals. Stars use unrounded values. Export before closing.',
        )}
      </p>
    </>
  )
}
