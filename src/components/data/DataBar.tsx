import { Button, Input, Modal, Popconfirm, Popover, Select } from 'antd'
import { Download, Filter, Settings2, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { useData } from '../../hooks/useData'
import { useStates } from '../../hooks/useStates'
import { ExportTypes } from '../../lib/sheet/formats'
import { Expression } from '../widgets/Expression'
import { ConfigAI } from './ConfigAI'

export function DataSummary() {
  const rows = useData((s) => s.dataRows.length)
  const cols = useData((s) => s.dataCols.length)
  const total = useData((s) => s.data?.length ?? 0)
  const filterExpression = useData((s) => s.filterExpression)
  return (
    <div className="data-summary">
      <p className="count">
        {rows}
        {filterExpression && ' / ' + total} 行 × {cols} 列
      </p>
      <Popover
        title={'筛选已排除 ' + (total - rows) + ' 行'}
        content={<Expression value={filterExpression} />}
        trigger="click"
      >
        <Button
          aria-label="查看筛选条件"
          icon={<Filter size={15} />}
          type={filterExpression ? 'primary' : 'text'}
        />
      </Popover>
    </div>
  )
}

export function DataActions() {
  const dataRows = useData((s) => s.dataRows)
  const setData = useData((s) => s.setData)
  const { disabled, setDisabled, messageApi, setStatResult } = useStates()
  const [dialog, setDialog] = useState<'export' | 'ai' | null>(null)
  const [filename, setFilename] = useState('')
  const [format, setFormat] = useState<ExportTypes>('xlsx')
  async function save() {
    setDisabled(true)
    try {
      const { downloadSheet } = await import('../../lib/sheet')
      downloadSheet(dataRows, format, filename.trim() || 'psychpen')
      setDialog(null)
      setFilename('')
      messageApi?.success('导出完成')
    } catch (error) {
      messageApi?.error(error instanceof Error ? error.message : '导出失败')
    } finally {
      setDisabled(false)
    }
  }
  async function clear() {
    setDisabled(true)
    try {
      await setData(null)
      setStatResult('')
      messageApi?.success('数据已清除')
    } catch {
      messageApi?.error('清除失败，请重试')
    } finally {
      setDisabled(false)
    }
  }
  return (
    <>
      <div className="data-actions">
        <Button
          disabled={disabled || !dataRows.length}
          aria-label="导出数据"
          title="导出数据"
          icon={<Download size={15} />}
          onClick={() => setDialog('export')}
        >
          <span className="data-action-label">导出数据</span>
        </Button>
        <Button
          aria-label="AI 设置"
          title="AI 设置"
          icon={<Settings2 size={15} />}
          onClick={() => setDialog('ai')}
        >
          <span className="data-action-label">AI 设置</span>
        </Button>
        <Popconfirm
          title="清除当前数据？"
          description="原始文件不受影响，未导出的修改将丢失。"
          okText="清除"
          okButtonProps={{ danger: true }}
          onConfirm={() => void clear()}
        >
          <Button
            aria-label="清除数据"
            title="清除数据"
            disabled={disabled}
            danger
            icon={<Trash2 size={15} />}
          >
            <span className="data-action-label">清除数据</span>
          </Button>
        </Popconfirm>
      </div>

      <Modal
        title="导出数据"
        open={dialog === 'export'}
        onCancel={() => setDialog(null)}
        onOk={() => void save()}
        okText="导出"
        confirmLoading={disabled}
      >
        <div className="my-5 grid gap-4">
          <label htmlFor="file-name">
            文件名
            <Input
              id="file-name"
              placeholder="psychpen"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
            />
          </label>
          <label htmlFor="file-format">
            导出格式
            <Select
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
      <Modal
        title="AI 辅助分析设置"
        open={dialog === 'ai'}
        destroyOnHidden
        footer={null}
        onCancel={() => setDialog(null)}
      >
        <ConfigAI onSaved={() => setDialog(null)} />
      </Modal>
    </>
  )
}
