import { Download, Filter, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { ExportTypes } from '../../lib/sheet/formats'
import { downloadSheet } from '../../lib/sheet/load'
import { Input } from '../controls/Inputs'
import { notify } from '../controls/notify'
import { Popover, ConfirmAction } from '../controls/Overlays'
import { Select } from '../controls/Select'
import { Activity } from '../widgets/Activity'
import { Expression } from '../widgets/Expression'
import { SheetDialog } from '../widgets/SheetDialog'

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
  const setData = useData((s) => s.setData)
  const reportDirty = useData((s) => s.reportDirty)
  const { disabled, setDisabled } = useStates()
  const [exportOpen, setExportOpen] = useState(false)
  const [filename, setFilename] = useState('')
  const [format, setFormat] = useState<ExportTypes>('xlsx')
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
      await downloadSheet(dataRows, format, filename.trim() || 'psychpen', controller.signal)
      setExportOpen(false)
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
    } catch {
      notify.error(tr('清除失败，请重试', 'Could not clear data. Try again'))
    } finally {
      setTask(undefined)
      setDisabled(false)
    }
  }
  return (
    <>
      <div className="data-actions">
        <button
          type="button"
          className="header-control"
          disabled={disabled || !dataRows.length}
          aria-label={tr('导出数据', 'Export data')}
          title={tr('导出数据', 'Export data')}
          onClick={() => setExportOpen(true)}
        >
          <Download size={16} />
          <span className="data-action-label">{tr('导出数据', 'Export')}</span>
        </button>
        <ConfirmAction
          title={tr('清除当前数据', 'Clear this dataset?')}
          description={
            reportDirty
              ? tr(
                  '统计报告有未导出的更改。清除数据后，报告和数据修改将一并删除。',
                  'Clearing the data will delete the statistical report, including changes you haven’t exported.',
                )
              : tr(
                  '本机统计报告和未导出的数据修改也会被清除。',
                  'This also removes the local statistical report and any unexported data edits.',
                )
          }
          confirmText={tr('清除', 'Clear')}
          danger
          confirm={() => void clear()}
        >
          <button
            type="button"
            className="header-control data-clear"
            aria-label={tr('清除数据', 'Clear data')}
            title={tr('清除数据', 'Clear data')}
            disabled={disabled}
          >
            {task === 'clear' ? (
              <Activity variant="inline" label={tr('正在清除', 'Clearing')} />
            ) : (
              <>
                <Trash2 size={16} aria-hidden />
                <span className="data-action-label">{tr('清除数据', 'Clear')}</span>
              </>
            )}
          </button>
        </ConfirmAction>
      </div>

      {exportOpen && (
        <SheetDialog
          compact
          locked={disabled}
          close={() => setExportOpen(false)}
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
                  options={Object.values(ExportTypes).map((type) => ({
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
                  task === 'save' ? exporting.current?.abort() : setExportOpen(false)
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
