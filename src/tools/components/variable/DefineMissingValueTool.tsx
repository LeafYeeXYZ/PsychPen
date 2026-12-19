import { Button, Tag } from 'antd'
import { flushSync } from 'react-dom'

import { useData } from '../../../hooks/useData.ts'
import { useStates } from '../../../hooks/useStates.ts'
import { action } from '../../../lib/actions'
import { sleep } from '../../../lib/utils.ts'
import { funcsLabel } from '../../../tools/tools.ts'
import { ALL_VARS_IDENTIFIER } from '../../../types.ts'
import { Funcs } from '../../enum.ts'

export function DefineMissingValueTool({
  done,
  onDone,
  variable_names,
  missing_values,
}: {
  done: boolean
  onDone: () => void
  variable_names: string[]
  missing_values: unknown[]
}) {
  const dataCols = useData((state) => state.dataCols)
  const updateData = useData((state) => state.updateData)
  const isLargeData = useData((state) => state.isLargeData)
  const messageApi = useStates((state) => state.messageApi)
  const disabled = useStates((state) => state.disabled)
  const setDisabled = useStates((state) => state.setDisabled)
  return (
    <>
      <div>
        执行函数{' '}
        <Tag color="blue" variant="outlined">
          {funcsLabel.get(Funcs.DEFINE_MISSING_VALUE)}
        </Tag>
        {done ? ', 已' : ', 是否确认'}定义变量
        {variable_names.includes(ALL_VARS_IDENTIFIER) ? (
          <Tag variant="outlined" className="ml-1!" color="blue">
            所有变量
          </Tag>
        ) : (
          variable_names.map((name) => (
            <Tag key={name} variant="outlined" className="ml-1!" color="blue">
              {name}
            </Tag>
          ))
        )}{' '}
        的缺失值为:
        {missing_values.map((value) => (
          <Tag key={String(value)} variant="outlined" className="ml-1!" color="yellow">
            {String(value)}
          </Tag>
        ))}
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
                if (variable_names.includes(ALL_VARS_IDENTIFIER)) {
                  await updateData(
                    dataCols.map((col) => ({
                      ...col,
                      missingValues: missing_values,
                    })),
                  )
                  onDone()
                  messageApi?.destroy()
                  messageApi?.success(
                    `已成功为所有变量定义缺失值, 用时 ${Date.now() - timestamp} 毫秒`,
                  )
                } else {
                  await updateData(
                    dataCols.map((col) => {
                      if (variable_names.includes(col.name)) {
                        return {
                          ...col,
                          missingValues: missing_values,
                        }
                      }
                      return col
                    }),
                  )
                  onDone()
                  messageApi?.destroy()
                  messageApi?.success(
                    `已成功为变量 ${variable_names
                      .map((name) => `"${name}"`)
                      .join('、')} 定义缺失值, 用时 ${Date.now() - timestamp} 毫秒`,
                  )
                }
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
          {done ? '已定义缺失值' : '确认定义缺失值'}
        </Button>
      </div>
    </>
  )
}
