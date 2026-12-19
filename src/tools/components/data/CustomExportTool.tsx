import { Button, Tag } from 'antd'
import { flushSync } from 'react-dom'

import { executeIsolated } from '../../../agent/sandbox/execute'
import { useData } from '../../../hooks/useData.ts'
import { useStates } from '../../../hooks/useStates.ts'
import { action } from '../../../lib/actions'
import { sleep } from '../../../lib/utils.ts'
import { funcsLabel } from '../../../tools/tools.ts'
import { Funcs } from '../../enum.ts'

export function CustomExportTool({
  done,
  onDone,
  file_name,
  file_type,
  function_code,
}: {
  done: boolean
  onDone: () => void
  file_name: string
  file_type: 'json' | 'txt' | 'csv' | 'md'
  function_code: string
}) {
  const dataRows = useData((state) => state.dataRows)
  const dataCols = useData((state) => state.dataCols)
  const isLargeData = useData((state) => state.isLargeData)
  const messageApi = useStates((state) => state.messageApi)
  const disabled = useStates((state) => state.disabled)
  const setDisabled = useStates((state) => state.setDisabled)
  return (
    <>
      <div>
        执行函数{' '}
        <Tag color="blue" variant="outlined">
          {funcsLabel.get(Funcs.CUSTOM_EXPORT)}
        </Tag>
        {done ? ', 已' : ', 是否确认'}执行以下代码{' '}
        <div className="my-2 rounded-none border bg-white p-3 dark:border-slate-600 dark:bg-slate-800">
          <pre className="overflow-x-auto">{function_code}</pre>
        </div>
        并将结果下载到文件{' '}
        <Tag variant="outlined" color="blue">
          {file_name || 'data'}.{file_type}
        </Tag>
      </div>
      <div>
        <Button
          block
          disabled={done || disabled}
          onClick={() =>
            action(async () => {
              try {
                flushSync(() => setDisabled(true))
                messageApi?.loading('正在处理数据...', 0)
                if (isLargeData) await sleep()
                const timestamp = Date.now()
                const result = await executeIsolated(function_code, dataRows, dataCols)
                const blob = new Blob([result], { type: 'text/plain' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `${file_name || 'data'}.${file_type}`
                a.click()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
                onDone()
                messageApi?.destroy()
                messageApi?.success(
                  `已成功执行代码并导出数据到文件"${file_name || 'data'}.${file_type}", 用时 ${Date.now() - timestamp} 毫秒`,
                )
              } catch (error) {
                messageApi?.destroy()
                messageApi?.error(
                  `数据处理失败: ${error instanceof Error ? error.message : String(error)}`,
                )
              } finally {
                setDisabled(false)
              }
            })
          }
        >
          {done ? '已执行代码导出数据' : '确认执行代码并导出数据'}
        </Button>
      </div>
    </>
  )
}
