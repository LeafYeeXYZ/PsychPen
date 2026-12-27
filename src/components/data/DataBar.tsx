import { Input, Modal, Popconfirm, Popover, Select } from 'antd'
import { Download, Filter, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useStates } from '../../hooks/useStates'
import { ExportTypes } from '../../lib/sheet/formats'
import { downloadSheet } from '../../lib/sheet/load'
import { Activity } from '../widgets/Activity'
import { Expression } from '../widgets/Expression'

export function DataSummary() {
  const rows = useData((s) => s.dataRows.length)
  const cols = useData((s) => s.dataCols.length)
  const total = useData((s) => s.data?.length ?? 0)
  const filterExpression = useData((s) => s.filterExpression)
  return (
    <div className="data-summary">
      <p className="count">
        <span>
          {rows}
          {filterExpression && ' / ' + total} 行
        </span>{' '}
        <span>× {cols} 列</span>
      </p>
      <Popover
        title={'筛选已排除 ' + (total - rows) + ' 行'}
        content={<Expression value={filterExpression} />}
        trigger="click"
      >
        <button
          type="button"
          className="data-filter"
          aria-label="查看筛选条件"
          title={filterExpression ? '筛选已排除 ' + (total - rows) + ' 行' : '查看筛选条件'}
          data-filtered={Boolean(filterExpression)}
        >
          <Filter size={16} />
        </button>
      </Popover>
    </div>
  )
}

export function DataActions() {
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
      messageApi?.success('导出完成')
    } catch (error) {
      if (!controller.signal.aborted)
        messageApi?.error(error instanceof Error ? error.message : '导出失败')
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
      messageApi?.success('数据已清除')
    } catch {
      messageApi?.error('清除失败，请重试')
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
          aria-label="导出数据"
          title="导出数据"
          onClick={() => setExportOpen(true)}
        >
          <Download size={16} />
          <span className="data-action-label">导出数据</span>
        </button>
        <Popconfirm
          title="清除当前数据"
          description="原始文件不受影响，本机分析记录和未导出的修改将一并清除"
          okText="清除"
          okButtonProps={{ danger: true }}
          onConfirm={() => void clear()}
        >
          <button
            type="button"
            className="header-control data-clear"
            aria-label="清除数据"
            title="清除数据"
            disabled={disabled}
          >
            {task === 'clear' ? (
              <Activity variant="inline" label="正在清除" />
            ) : (
              <>
                <Trash2 size={16} aria-hidden />
                <span className="data-action-label">清除数据</span>
              </>
            )}
          </button>
        </Popconfirm>
      </div>

      <Modal
        title={
          <span className="drawer-title">
            <Download size={18} aria-hidden />
            导出数据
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
              {task === 'save' ? '取消导出' : '取消'}
            </button>
            <button
              type="button"
              className="action-button primary"
              disabled={disabled}
              onClick={() => void save()}
            >
              {task === 'save' ? (
                <Activity variant="inline" label="正在导出" />
              ) : (
                <>
                  <Download size={16} aria-hidden />
                  导出
                </>
              )}
            </button>
          </div>
        }
      >
        <div className="my-5 grid gap-4">
          <label htmlFor="file-name">
            文件名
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
            导出格式
            <Select
              disabled={disabled}
              id="file-format"
              className="w-full"
              aria-label="导出格式"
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
