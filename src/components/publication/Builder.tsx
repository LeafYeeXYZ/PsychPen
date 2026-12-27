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
import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../hooks/useNav'
import {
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
import { isCurrent, type Entry } from '../../lib/records/archive'
import { uiText } from '../../lib/uiText'
import { errorMessage, ResultGrid } from '../study/shared'
import { Activity } from '../widgets/Activity'
import { Result } from '../widgets/Result'
import { useNarrowSheet } from '../widgets/SheetDialog'

const ChartPanel = lazy(() =>
  import('../widgets/ReportChart').then((m) => ({ default: m.ChartPanel })),
)
const kinds = { table: '表格', chart: '插图', original: '整份报告' }

function TablePreview({ table, settings }: { table: ResultTable; settings: BookSettings }) {
  const [status, tell] = useState('')
  async function copy(exact: boolean) {
    try {
      await navigator.clipboard.writeText(sheetText(table, settings, exact))
      tell(exact ? '已复制未取整数值，区间上下限分列' : '已按预览格式复制，可粘贴到电子表格')
    } catch {
      tell('无法访问剪贴板，请允许复制或下载文件')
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
          <ClipboardCopy size={14} /> 复制表格
        </button>
        <button type="button" className="action-button" onClick={() => void copy(true)}>
          <Table2 size={14} /> 复制未取整数值
        </button>
        <span role="status">{status}</span>
      </div>
    </>
  )
}

export default function Builder({ entries, back }: { entries: Entry[]; back: () => void }) {
  const narrow = useNarrowSheet()
  const [mode, setMode] = useState<'图表' | '编辑' | '预览'>('预览')
  const study = useData((s) => s.study)
  const [items, setItems] = useState(() => bookItems(entries))
  const [key, select] = useState(items[0].key)
  const [settings, set] = useState(initialSettings)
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
    update('正在整理报告')
    try {
      const result = await generateBook(content, settings, kind, controller.signal, update)
      controller.signal.throwIfAborted()
      saveBook(result, settings.title, kind)
    } catch (e) {
      tell(controller.signal.aborted ? '已取消导出' : uiText(errorMessage(e)))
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
          aria-label="返回记录"
          title="返回记录"
          disabled={busy}
          onClick={back}
        >
          <ArrowLeft size={16} /> {!narrow && '返回记录'}
        </button>
        {!narrow && (
          <span>
            {entries.length} 条记录 · 已选 {content.length} / {items.length} 项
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
              <Square size={14} /> 取消导出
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
              <Download size={15} /> 导出 Word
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
        <div role="group" aria-label="编排视图" className="panel-options book-tabs">
          {(['图表', '编辑', '预览'] as const).map((tab) => (
            <button
              type="button"
              key={tab}
              aria-pressed={mode === tab}
              onClick={() => changeMode(tab)}
            >
              {tab}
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
            全选 · 图表顺序
          </label>
          {items.map((v, i) => (
            <div key={v.key} className="record-item" data-active={key === v.key} id={prefix + i}>
              <input
                type="checkbox"
                aria-label={'纳入第 ' + (i + 1) + ' 项 ' + v.title}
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
                  {i + 1}　{v.title.trim() || methods[v.source.method]}
                </strong>
                <span>{v.source.columns.join('、') || methods[v.source.method]}</span>
                <small>
                  {kinds[v.kind]} · {isCurrent(v.source, study) ? '当前' : '历史'} ·{' '}
                  {v.source.inputRows} 行
                </small>
              </button>
            </div>
          ))}
        </div>
        <div ref={editor} className="book-editor">
          <div className="book-form">
            <label>
              报告标题
              <input
                maxLength={160}
                value={settings.title}
                placeholder={initialSettings.title}
                onChange={(e) => set({ ...settings, title: e.target.value })}
              />
            </label>
            <label>
              小数位
              <select
                value={settings.digits}
                onChange={(e) => set({ ...settings, digits: Number(e.target.value) })}
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} 位
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="book-options">
            <label>
              <input
                type="checkbox"
                checked={settings.stars}
                onChange={(e) => set({ ...settings, stars: e.target.checked })}
              />
              显著性星号
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.provenance}
                onChange={(e) => set({ ...settings, provenance: e.target.checked })}
              />
              标注分析来源
            </label>
            <details>
              <summary>文末说明{settings.note.trim() && ' · 已填写'}</summary>
              <textarea
                aria-label="文末说明"
                rows={2}
                maxLength={2500}
                value={settings.note}
                onChange={(e) => set({ ...settings, note: e.target.value })}
              />
            </details>
          </div>
          {warnings.length > 0 && (
            <p role="status" className="book-review">
              请核对　{warnings.join(' · ')}
            </p>
          )}
          <div className="sheet-actions book-order">
            <strong>
              第 {position + 1} 项 · {kinds[item.kind]}
            </strong>
            <button
              type="button"
              className="action-button"
              disabled={!position}
              onClick={() => shift(-1)}
            >
              <ArrowUp size={14} /> 上移
            </button>
            <button
              type="button"
              className="action-button"
              disabled={position === items.length - 1}
              onClick={() => shift(1)}
            >
              <ArrowDown size={14} /> 下移
            </button>
          </div>
          <p className="book-info">
            {methods[source.method]} · {new Date(source.created).toLocaleString('zh-CN')} ·{' '}
            {source.recipe.filter ? '筛选 ' + source.recipe.filter : '未筛选'} · {source.inputRows}{' '}
            行
          </p>
          <label>
            本项标题
            <input
              maxLength={160}
              placeholder={methods[source.method]}
              value={item.title}
              onChange={(e) => edit(item, { title: e.target.value })}
            />
          </label>
          <label>
            本项注释
            <input
              maxLength={1500}
              value={item.note}
              placeholder="可补充筛选条件、计分或样本差异"
              onChange={(e) => edit(item, { note: e.target.value })}
            />
          </label>
          {(!narrow || mode === '预览') && (
            <>
              <h3>{active?.caption ?? '本项未勾选，导出时将跳过'}</h3>
              {item.kind === 'table' ? (
                <TablePreview key={key} table={item.table} settings={settings} />
              ) : item.kind === 'chart' ? (
                <div className="book-chart">
                  <Suspense fallback={<Activity label="正在生成图表预览" />}>
                    <ChartPanel chart={item.chart} />
                  </Suspense>
                </div>
              ) : (
                <div className="book-original">
                  <Result result={source.report} title="原始报告" />
                </div>
              )}
              {!!active?.notes.length && <p className="book-notes">注　{active.notes.join(' ')}</p>}
            </>
          )}
        </div>
      </fieldset>
      <p className="sheet-foot">
        勾选要导出的内容，选中标题可调整顺序和注释。p 值至少保留三位，星号按未取整的 p
        值判定。离开编排后不保留编辑
      </p>
    </>
  )
}
