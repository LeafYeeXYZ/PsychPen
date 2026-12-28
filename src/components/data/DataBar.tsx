import { Input, Modal, Popconfirm, Popover, Select } from 'antd'
import { Download, Filter, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { ExportTypes } from '../../lib/sheet/formats'
import { downloadSheet } from '../../lib/sheet/load'
import { Activity } from '../widgets/Activity'
import { Expression } from '../widgets/Expression'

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
        trigger="click"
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
  const { disabled, setDisabled, messageApi } = useStates()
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
      messageApi?.success(tr('导出完成', 'Export complete'))
    } catch (error) {
      if (!controller.signal.aborted)
        messageApi?.error(error instanceof Error ? error.message : tr('导出失败', 'Export failed'))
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
      messageApi?.success(tr('数据已清除', 'Data cleared'))
    } catch {
      messageApi?.error(tr('清除失败，请重试', 'Could not clear data. Try again'))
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
        <Popconfirm
          title={tr('清除当前数据', 'Clear this dataset?')}
          description={tr(
            '将同时清除本机分析记录和未导出的修改',
            'This also removes local analysis history and unsaved changes.',
          )}
          okText={tr('清除', 'Clear')}
          okButtonProps={{ danger: true }}
          onConfirm={() => void clear()}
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
        </Popconfirm>
      </div>

      <Modal
        title={
          <span className="drawer-title">
            <Download size={18} aria-hidden />
            {tr('导出数据', 'Export data')}
          </span>
        }
        open={exportOpen}
        closable={!disabled}
        onCancel={() => {
          if (!disabled) setExportOpen(false)
        }}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="action-button"
              disabled={disabled && task !== 'save'}
              onClick={() => (task === 'save' ? exporting.current?.abort() : setExportOpen(false))}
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
        }
      >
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
      </Modal>
    </>
  )
}
