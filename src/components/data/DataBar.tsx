import { ChevronDown, Columns2, Download, Filter, Rows2, Trash2 } from 'lucide-react'
import { exportFormats, type ExportFormat } from 'psychpen/sheet'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { downloadSheet } from '../../lib/sheet/load'
import { Input } from '../controls/Inputs'
import { notify } from '../controls/notify'
import { Popover } from '../controls/Overlays'
import { Select } from '../controls/Select'
import { usePopup } from '../controls/usePopup'
import { Activity } from '../widgets/Activity'
import { Expression } from '../widgets/Expression'
import { SheetDialog } from '../widgets/SheetDialog'

const CombineData = lazy(() => import('./CombineData'))

export function DataSummary() {
  const tr = useText()
  const rows = useData((s) => s.dataRows.length)
  const cols = useData((s) => s.dataCols.length)
  const total = useData((s) => s.data?.length ?? 0)
  const filterExpression = useData((s) => s.filterExpression)
  return (
    <div className="data-summary">
      <p className="count">
        <span>
          {rows}
          {filterExpression && ' / ' + total}{' '}
          {tr('行', (filterExpression ? total : rows) === 1 ? 'row' : 'rows')}
        </span>{' '}
        <span>
          × {cols} {tr('列', cols === 1 ? 'column' : 'columns')}
        </span>
      </p>
      <Popover
        title={tr('筛选已排除 {0} 行', 'Rows filtered out: {0}', total - rows)}
        content={<Expression value={filterExpression} />}
      >
        <button
          type="button"
          className="data-filter"
          aria-label={tr('查看筛选条件', 'View filter')}
          title={
            filterExpression
              ? tr('筛选已排除 {0} 行', 'Rows filtered out: {0}', total - rows)
              : tr('查看筛选条件', 'View filter')
          }
          data-filtered={Boolean(filterExpression)}
        >
          <Filter size={16} />
        </button>
      </Popover>
    </div>
  )
}

export function DataActions() {
  const tr = useText()
  const dataRows = useData((s) => s.dataRows)
  const dataCols = useData((s) => s.dataCols)
  const setData = useData((s) => s.setData)
  const reportDirty = useData((s) => s.reportDirty)
  const { disabled, setDisabled } = useStates()
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<'save' | 'clear' | 'merge' | 'append'>()
  const menu = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const { anchor, panel } = usePopup(open, () => {
    if (document.getElementById(menu)?.contains(document.activeElement)) trigger.current?.focus()
    setOpen(false)
  })
  function choose(action: typeof dialog) {
    trigger.current?.focus()
    setOpen(false)
    setDialog(action)
  }
  const [filename, setFilename] = useState('')
  const [format, setFormat] = useState<ExportFormat>('xlsx')
  const [task, setTask] = useState<'save' | 'clear'>()
  const exporting = useRef<AbortController | null>(null)
  useEffect(() => () => exporting.current?.abort(), [])
  async function save() {
    if (disabled || exporting.current) return
    const controller = new AbortController()
    exporting.current = controller
    setDisabled(true)
    setTask('save')
    try {
      await downloadSheet(
        dataRows,
        format,
        filename.trim() || 'psychpen',
        controller.signal,
        dataCols,
      )
      setDialog(undefined)
      setFilename('')
      notify.success(tr('导出完成', 'Export complete'))
    } catch (error) {
      if (!controller.signal.aborted)
        notify.error(error instanceof Error ? error.message : tr('导出失败', 'Export failed'))
    } finally {
      exporting.current = null
      controller.abort()
      setTask(undefined)
      setDisabled(false)
    }
  }
  async function clear() {
    if (disabled) return
    setDisabled(true)
    setTask('clear')
    try {
      await setData(null)
      notify.success(tr('数据已清除', 'Data cleared'))
    } catch (error) {
      notify.error(
        error instanceof Error
          ? error.message
          : tr('清除失败，请重试', 'Could not clear data. Try again'),
      )
    } finally {
      setTask(undefined)
      setDisabled(false)
    }
  }
  return (
    <>
      <div className="data-actions" ref={anchor}>
        <button
          type="button"
          className="header-control"
          ref={trigger}
          aria-expanded={open}
          aria-controls={open ? menu : undefined}
          disabled={disabled}
          onClick={() => setOpen(!open)}
        >
          {task === 'clear' ? (
            <Activity variant="inline" label={tr('正在清除', 'Clearing')} />
          ) : (
            <>
              {tr('数据操作', 'Data actions')} <ChevronDown size={16} aria-hidden />
            </>
          )}
        </button>
        {open && (
          <div
            ref={panel}
            id={menu}
            role="group"
            aria-label={tr('数据操作', 'Data actions')}
            popover="manual"
            className="control-popup data-menu"
          >
            <button type="button" onClick={() => choose('merge')}>
              <Columns2 size={16} aria-hidden />
              {tr('按 ID 合并', 'Merge by ID')}
            </button>
            <button type="button" onClick={() => choose('append')}>
              <Rows2 size={16} aria-hidden />
              {tr('追加行', 'Append rows')}
            </button>
            <button type="button" onClick={() => choose('save')} disabled={!dataRows.length}>
              <Download size={16} aria-hidden />
              {tr('导出数据', 'Export data')}
            </button>
            <button type="button" className="data-clear" onClick={() => choose('clear')}>
              <Trash2 size={16} aria-hidden />
              {tr('清除数据', 'Clear data')}
            </button>
          </div>
        )}
      </div>
      {(dialog === 'append' || dialog === 'merge') && (
        <Suspense fallback={null}>
          <CombineData kind={dialog} close={() => setDialog(undefined)} />
        </Suspense>
      )}
      {dialog === 'clear' && (
        <SheetDialog
          compact
          title={tr('清除当前数据', 'Clear this dataset?')}
          close={() => setDialog(undefined)}
        >
          <p className="confirm-description">
            {reportDirty
              ? tr(
                  '统计报告有未导出的更改。清除数据后，报告和数据修改将一并删除。',
                  'Clearing the data will delete the statistical report, including changes you haven’t exported.',
                )
              : tr(
                  '本机统计报告和未导出的数据修改也会被清除。',
                  'This also removes the local statistical report and any unexported data edits.',
                )}
          </p>
          <div className="sheet-actions">
            <button className="action-button" type="button" onClick={() => setDialog(undefined)}>
              {tr('取消', 'Cancel')}
            </button>
            <button
              className="action-button destructive"
              type="button"
              disabled={disabled}
              onClick={() => {
                setDialog(undefined)
                void clear()
              }}
            >
              {tr('清除', 'Clear')}
            </button>
          </div>
        </SheetDialog>
      )}
      {dialog === 'save' && (
        <SheetDialog
          compact
          locked={disabled}
          close={() => setDialog(undefined)}
          title={
            <span className="drawer-title">
              <Download size={18} aria-hidden />
              {tr('导出数据', 'Export data')}
            </span>
          }
        >
          <div className="export-controls">
            {' '}
            <div className="my-5 grid gap-4">
              <label htmlFor="file-name">
                {tr('文件名', 'File name')}
                <Input
                  disabled={disabled}
                  onPressEnter={() => void save()}
                  id="file-name"
                  placeholder="psychpen"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                />
              </label>
              <label htmlFor="file-format">
                {tr('导出格式', 'Export format')}
                <Select
                  disabled={disabled}
                  id="file-format"
                  className="w-full"
                  aria-label={tr('导出格式', 'Export format')}
                  value={format}
                  onChange={setFormat}
                  options={exportFormats.map((type) => ({
                    value: type,
                    label: '.' + type,
                  }))}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="action-button"
                disabled={disabled && task !== 'save'}
                onClick={() =>
                  task === 'save' ? exporting.current?.abort() : setDialog(undefined)
                }
              >
                {task === 'save' ? tr('取消导出', 'Cancel export') : tr('取消', 'Cancel')}
              </button>
              <button
                type="button"
                className="action-button primary"
                disabled={disabled}
                onClick={() => void save()}
              >
                {task === 'save' ? (
                  <Activity variant="inline" label={tr('正在导出', 'Exporting')} />
                ) : (
                  <>
                    <Download size={16} aria-hidden />
                    {tr('导出', 'Export')}
                  </>
                )}
              </button>
            </div>
          </div>
        </SheetDialog>
      )}
    </>
  )
}
