import { Button, Tag } from 'antd'
import { flushSync } from 'react-dom'

import { Expression } from '../../../components/widgets/Expression.tsx'
import { useData } from '../../../hooks/useData.ts'
import { useStates } from '../../../hooks/useStates.ts'
import { action } from '../../../lib/actions'
import { sleep } from '../../../lib/utils.ts'
import { funcsLabel } from '../../../tools/tools.ts'
import { Funcs } from '../../enum.ts'

export function ApplyFilterTool({
  done,
  onDone,
  filter_expression,
}: {
  done: boolean
  onDone: () => void
  filter_expression: string
}) {
  const setFilterExpression = useData((state) => state.setFilterExpression)
  const isLargeData = useData((state) => state.isLargeData)
  const messageApi = useStates((state) => state.messageApi)
  const disabled = useStates((state) => state.disabled)
  const setDisabled = useStates((state) => state.setDisabled)
  return (
    <>
      <div>
        执行函数{' '}
        <Tag color="blue" variant="outlined">
          {funcsLabel.get(Funcs.APPLY_FILTER)}
        </Tag>
        {done ? ', 已' : ', 是否确认'}设置数据筛选规则, 表达式如下:
      </div>
      <div className="rounded-none border bg-white p-3 dark:border-slate-600 dark:bg-slate-800">
        <Expression value={filter_expression} />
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
                await setFilterExpression(filter_expression)
                onDone()
                messageApi?.destroy()
                messageApi?.success(`已成功设置数据筛选规则, 用时 ${Date.now() - timestamp} 毫秒`)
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
          {done ? '已设置筛选规则' : '确认设置筛选规则'}
        </Button>
      </div>
    </>
  )
}
