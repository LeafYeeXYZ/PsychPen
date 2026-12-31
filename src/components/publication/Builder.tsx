import { ArrowDown, ArrowUp, Download, FileText, GripVertical, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ErrorBoundary } from 'react-error-boundary'

import { useData } from '../../hooks/useData'
import { useLanguage, useText } from '../../hooks/useLanguage'
import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../hooks/useNav'
import { renderMarkdown } from '../../lib/markdown'
import { menuName } from '../../lib/menu'
import { reportTitle, sections, type Section } from '../../lib/publication/book'
import { reportFigure } from '../../lib/publication/chart'
import { generateBook, saveBook } from '../../lib/publication/export'
import { recordColumns } from '../../lib/records/report'
import { uiText } from '../../lib/uiText'
import { ConfirmAction } from '../controls/Overlays'
import { Select } from '../controls/Select'
import { errorMessage } from '../study/shared'
import { Activity } from '../widgets/Activity'
import { FigureView } from '../widgets/FigureView'
import { SheetDialog } from '../widgets/SheetDialog'

const precision = [2, 3, 4, 5, 6].map((value) => ({ value, label: String(value) }))

function PreviewError({ error }: { error: unknown }) {
  return <p role="alert">{uiText(errorMessage(error))}</p>
}

function Preview({ section }: { section: Section }) {
  const id = useId()
  const body = useMemo(() => {
    if (section.kind === 'markdown')
      return (
        <div
          className="book-text"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(section.markdown) }}
        />
      )
    const figure = section.kind === 'chart' ? reportFigure(section.chart) : section.figure
    return <FigureView id={id} figure={figure} table={false} />
  }, [section, id])
  return (
    <>
      <h3>{section.caption}</h3>
      {body}
      {section.notes.map((note, index) => (
        <p className="book-note" key={index}>
          {note}
        </p>
      ))}
    </>
  )
}

export default function Builder({ close }: { close: () => void }) {
  const tr = useText()
  const language = useLanguage()
  const report = useData((s) => s.report)
  const digits = useData((s) => s.digits)
  const notice = useData((s) => s.reportNotice)
  const setReport = useData((s) => s.setReport)
  const setDigits = useData((s) => s.setDigits)
  const content = useMemo(() => sections(report, digits), [report, digits])
  const prefix = useId()
  const [active, select] = useState(report[0]?.id)
  const [drag, setDrag] = useState<{ from: number; to: number }>()
  const [progress, update] = useState('')
  const [error, warn] = useState('')
  const operation = useRef<AbortController | null>(null)
  const busy = !!progress
  useEffect(() => {
    const cancel = () => operation.current?.abort()
    window.addEventListener('pagehide', cancel)
    return () => {
      window.removeEventListener('pagehide', cancel)
      cancel()
    }
  }, [])

  function locate(id: string) {
    select(id)
    requestAnimationFrame(() => {
      document.getElementById(prefix + id)?.scrollIntoView({ block: 'start' })
      document.getElementById(prefix + 'item-' + id)?.scrollIntoView({ block: 'nearest' })
    })
  }

  function move(from: number, to: number) {
    if (busy || from === to || to < 0 || to >= report.length) return
    const items = report.slice()
    const [item] = items.splice(from, 1)
    items.splice(to, 0, item)
    setReport(items)
    locate(item.id)
  }

  function remove(index: number) {
    const items = report.toSpliced(index, 1)
    setReport(items)
    if (active === report[index].id && items.length) locate((items[index] ?? items[index - 1]).id)
  }

  async function download(kind: 'md' | 'docx') {
    if (operation.current || !content.length) return
    const controller = new AbortController()
    operation.current = controller
    warn('')
    update(tr('正在整理报告', 'Preparing report'))
    try {
      const file = await generateBook(content, kind, controller.signal, update)
      controller.signal.throwIfAborted()
      saveBook(file, kind)
      const current = useData.getState()
      if (current.report === report && current.digits === digits) current.markExported()
    } catch (e) {
      if (!controller.signal.aborted) warn(uiText(errorMessage(e)))
    } finally {
      operation.current = null
      update('')
    }
  }

  return (
    <SheetDialog title={reportTitle()} close={close} locked={busy}>
      {notice && (
        <p className="book-notice" role="status">
          {notice}
        </p>
      )}
      {!report.length ? (
        <div className="result-hint m-auto">
          <FileText size={32} strokeWidth={1.5} aria-hidden />
          <h2>{tr('报告还是空的', 'Your report is empty')}</h2>
          <p>
            {tr(
              '在统计或绘图结果旁点击「加入报告」',
              'Select “Add to report” beside a statistical result or plot.',
            )}
          </p>
        </div>
      ) : (
        <>
          <div className="book-body">
            <ol className="book-list" aria-label={tr('报告目录', 'Report contents')}>
              {report.map((item, index) => {
                const title =
                  'method' in item ? menuName(methods[item.method], language) : item.title
                const summary = ('method' in item ? recordColumns(item) : item.columns).join(
                  tr('、', ', '),
                )
                const sortable = !busy && report.length > 1
                const up = tr('上移「{0}」', 'Move {0} up', title)
                const down = tr('下移「{0}」', 'Move {0} down', title)
                const discard = tr('移除「{0}」', 'Remove {0}', title)
                return (
                  <li
                    key={item.id}
                    id={prefix + 'item-' + item.id}
                    data-drop={
                      drag?.to === index && drag.from !== index
                        ? drag.from < index
                          ? 'after'
                          : 'before'
                        : undefined
                    }
                  >
                    <button
                      className="book-link"
                      type="button"
                      draggable={sortable}
                      onDragOver={(event) => {
                        if (!drag) return
                        event.preventDefault()
                        if (drag.to !== index) setDrag({ ...drag, to: index })
                      }}
                      onDrop={(event) => {
                        if (!drag) return
                        event.preventDefault()
                        move(drag.from, index)
                        setDrag(undefined)
                      }}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move'
                        event.dataTransfer.setData('text/plain', title)
                        setDrag({ from: index, to: index })
                      }}
                      onDragEnd={() => setDrag(undefined)}
                      onKeyDown={(event) => {
                        if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
                        event.preventDefault()
                        move(index, index + (event.key === 'ArrowUp' ? -1 : 1))
                      }}
                      aria-current={active === item.id ? 'location' : undefined}
                      onClick={() => locate(item.id)}
                      title={summary ? title + '\n' + summary : title}
                    >
                      {report.length > 1 && <GripVertical size={16} aria-hidden />}
                      <span>
                        <strong>{title}</strong>
                        {summary && <small>{summary}</small>}
                      </span>
                    </button>
                    {report.length > 1 && (
                      <>
                        <button
                          type="button"
                          title={up}
                          aria-label={up}
                          disabled={!sortable || index === 0}
                          onClick={() => move(index, index - 1)}
                        >
                          <ArrowUp size={16} aria-hidden />
                        </button>
                        <button
                          type="button"
                          title={down}
                          aria-label={down}
                          disabled={!sortable || index === report.length - 1}
                          onClick={() => move(index, index + 1)}
                        >
                          <ArrowDown size={16} aria-hidden />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      title={discard}
                      aria-label={discard}
                      disabled={busy}
                      onClick={() => remove(index)}
                    >
                      <X size={16} aria-hidden />
                    </button>
                  </li>
                )
              })}
            </ol>
            <div
              className="book-preview"
              role="region"
              aria-label={tr('报告预览', 'Report preview')}
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- This scroll region must accept keyboard focus in Safari.
              tabIndex={0}
            >
              {content.map((section, index) => (
                <section
                  key={section.key}
                  id={
                    section.sourceId !== content[index - 1]?.sourceId
                      ? prefix + section.sourceId
                      : undefined
                  }
                >
                  <ErrorBoundary FallbackComponent={PreviewError} resetKeys={[section]}>
                    <Preview section={section} />
                  </ErrorBoundary>
                </section>
              ))}
            </div>
          </div>
          {error && (
            <p className="book-notice" role="alert">
              {error}
            </p>
          )}
          <div className="book-bar">
            {busy ? (
              <>
                <Activity variant="inline" label={progress} />
                <button
                  type="button"
                  className="action-button"
                  onClick={() => operation.current?.abort()}
                >
                  {tr('取消导出', 'Cancel export')}
                </button>
              </>
            ) : (
              <>
                <ConfirmAction
                  title={tr('清空统计报告？', 'Clear the statistical report?')}
                  description={tr(
                    '报告中的所有结果和图表都将移除。此操作无法撤销。',
                    'All results and plots will be removed from the report. This cannot be undone.',
                  )}
                  confirmText={tr('清空', 'Clear')}
                  confirm={() => setReport([])}
                  danger
                >
                  <button type="button" className="action-button">
                    {tr('清空', 'Clear')}
                  </button>
                </ConfirmAction>
                <label>
                  {tr('小数位数', 'Decimal places')}
                  <Select options={precision} value={digits} onChange={setDigits} />
                </label>
                <button type="button" className="action-button" onClick={() => void download('md')}>
                  <Download size={15} aria-hidden /> {tr('导出 Markdown', 'Export Markdown')}
                </button>
                <button
                  type="button"
                  className="action-button primary"
                  onClick={() => void download('docx')}
                >
                  <Download size={15} aria-hidden /> {tr('导出 Word', 'Export Word')}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </SheetDialog>
  )
}
