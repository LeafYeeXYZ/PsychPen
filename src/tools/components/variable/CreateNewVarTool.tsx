import { Button, Tag } from 'antd'
import { flushSync } from 'react-dom'

import { Expression } from '../../../components/widgets/Expression.tsx'
import { useData } from '../../../hooks/useData.ts'
import { useStates } from '../../../hooks/useStates.ts'
import { action } from '../../../lib/actions'
import { sleep } from '../../../lib/utils.ts'
import { funcsLabel } from '../../../tools/tools.ts'
import { Funcs } from '../../enum.ts'

export function CreateNewVarTool({
  done,
  onDone,
  variable_name,
  calc_expression,
}: {
  done: boolean
  onDone: () => void
  variable_name: string
  calc_expression: string
}) {
  const addNewVar = useData((state) => state.addNewVar)
  const isLargeData = useData((state) => state.isLargeData)
  const messageApi = useStates((state) => state.messageApi)
  const disabled = useStates((state) => state.disabled)
  const setDisabled = useStates((state) => state.setDisabled)
  return (
    <>
      <div>
        执行函数{' '}
        <Tag color="blue" variant="outlined">
          {funcsLabel.get(Funcs.CREATE_NEW_VAR)}
        </Tag>
        {done ? ', 已' : ', 是否确认'}生成新变量{' '}
        <Tag variant="outlined" color="blue">
          {variable_name}
        </Tag>
        , 计算表达式为如下:
      </div>
      <div className="rounded-none border bg-white p-3 dark:border-slate-600 dark:bg-slate-800">
        <Expression value={calc_expression} />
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
                await addNewVar(variable_name, calc_expression)
                onDone()
                messageApi?.destroy()
                messageApi?.success(
                  `已成功生成新变量"${variable_name}", 用时 ${Date.now() - timestamp} 毫秒`,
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
          {done ? '已生成新变量' : '确认生成新变量'}
        </Button>
      </div>
    </>
  )
}
