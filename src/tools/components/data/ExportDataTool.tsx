import { Button, Tag } from 'antd'

import { useData } from '../../../hooks/useData.ts'
import { useStates } from '../../../hooks/useStates.ts'
import { downloadSheet, ExportTypes } from '../../../lib/sheet'
import { funcsLabel } from '../../../tools/tools.ts'
import { Funcs } from '../../enum.ts'

export function ExportDataTool({
  done,
  onDone,
  file_name,
  file_type,
}: {
  done: boolean
  onDone: () => void
  file_name: string
  file_type: ExportTypes
}) {
  const dataRows = useData((state) => state.dataRows)
  const messageApi = useStates((state) => state.messageApi)
  const disabled = useStates((state) => state.disabled)
  return (
    <>
      <div>
        执行函数{' '}
        <Tag color="blue" variant="outlined">
          {funcsLabel.get(Funcs.EXPORT_DATA)}
        </Tag>
        {done ? ', 已' : ', 是否确认'}导出数据到文件{' '}
        <Tag variant="outlined" color="blue">
          {file_name || 'data'}.{file_type || 'xlsx'}
        </Tag>
      </div>
      <div>
        <Button
          block
          disabled={done || disabled}
          onClick={() => {
            downloadSheet(dataRows, file_type, file_name || undefined)
            onDone()
            messageApi?.success(
              `已成功导出数据到文件"${file_name || 'data'}.${file_type || 'xlsx'}"`,
            )
          }}
        >
          {done ? '已导出数据' : '确认导出数据'}
        </Button>
      </div>
    </>
  )
}
