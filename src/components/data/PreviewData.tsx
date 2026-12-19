import { AgGridReact } from 'ag-grid-react'
import { Button, Input, Modal, Popconfirm, Popover, Select } from 'antd'
import { Download, Filter, Settings2, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { useData } from '../../hooks/useData'
import { useStates } from '../../hooks/useStates'
import { ExportTypes } from '../../lib/sheet/formats'
import { displayValue } from '../../lib/utils'
import type { DataRow } from '../../types'
import { Expression } from '../widgets/Expression'
import { ConfigAI } from './ConfigAI'
import { gridTheme } from './grid'

export function PreviewData() {
  const { dataCols, dataRows, filterExpression, data, setData, temporary, legacySnapshot } =
    useData()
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
    <section className="workspace">
      <div className="workspace-bar data-bar">
        <h1>数据</h1>
        <p className="count">
          {dataRows.length}
          {filterExpression && ' / ' + data?.length} 行 × {dataCols.length} 列
        </p>
        <Popover
          title={'筛选已排除 ' + ((data?.length ?? 0) - dataRows.length) + ' 行'}
          content={<Expression value={filterExpression} />}
          trigger="click"
        >
          <Button
            aria-label="查看筛选条件"
            icon={<Filter size={15} />}
            type={filterExpression ? 'primary' : 'text'}
          />
        </Popover>
        {temporary && (
          <span role="status" className="text-xs">
            仅本次会话有效，请及时导出
          </span>
        )}
        {legacySnapshot && (
          <span role="status" className="text-xs">
            已恢复旧版快照，请检查变量设置和筛选条件后再计算
          </span>
        )}
        <div className="data-actions">
          <Button
            disabled={disabled || !dataRows.length}
            icon={<Download size={15} />}
            onClick={() => setDialog('export')}
          >
            导出数据
          </Button>
          <Button icon={<Settings2 size={15} />} onClick={() => setDialog('ai')}>
            AI 设置
          </Button>
          <Popconfirm
            title="清除当前数据？"
            description="原始文件不受影响，未导出的修改将丢失。"
            okText="清除"
            okButtonProps={{ danger: true }}
            onConfirm={() => void clear()}
          >
            <Button disabled={disabled} danger icon={<Trash2 size={15} />}>
              清除数据
            </Button>
          </Popconfirm>
        </div>
      </div>
      <div className="workspace-body">
        <AgGridReact<DataRow>
          theme={gridTheme}
          rowData={dataRows}
          suppressFieldDotNotation
          defaultColDef={{ minWidth: 140, width: 180, resizable: true }}
          columnDefs={dataCols.map((col) => ({
            field: col.name,
            headerName: col.name + ' [' + (col.type === '等距或等比数据' ? '数值' : '分类') + ']',
            valueFormatter: ({ value }) => displayValue(value),
          }))}
        />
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
    </section>
  )
}
