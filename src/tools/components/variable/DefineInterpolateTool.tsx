import { Button, Tag } from 'antd'
import { flushSync } from 'react-dom'

import { useData } from '../../../hooks/useData.ts'
import { useStates } from '../../../hooks/useStates.ts'
import { action } from '../../../lib/actions'
import { sleep } from '../../../lib/utils.ts'
import { funcsLabel } from '../../../tools/tools.ts'
import { ALL_VARS_IDENTIFIER, type ALLOWED_INTERPOLATION_METHODS } from '../../../types.ts'
import { Funcs } from '../../enum.ts'

export function DefineInterpolateTool({
  done,
  onDone,
  variable_names,
  method,
  reference_variable,
}: {
  done: boolean
  onDone: () => void
  variable_names: string[]
  method: ALLOWED_INTERPOLATION_METHODS
  reference_variable?: string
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
          {funcsLabel.get(Funcs.DEFINE_INTERPOLATE)}
        </Tag>
        {done ? ', 已' : ', 是否确认'}设置变量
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
        的插值方法为:
        <Tag variant="outlined" className="ml-1!" color="yellow">
          {method}
        </Tag>
        {reference_variable && (
          <>
            , 插值参考变量为:
            <Tag variant="outlined" className="ml-1!" color="yellow">
              {reference_variable}
            </Tag>
          </>
        )}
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
                    dataCols.map((col) => {
                      if (col.type === '等距或等比数据') {
                        return {
                          ...col,
                          missingMethod: method,
                          missingRefer: reference_variable,
                        }
                      }
                      return col
                    }),
                  )
                  onDone()
                  messageApi?.destroy()
                  messageApi?.success(
                    `已成功为所有变量设置插值方法, 用时 ${Date.now() - timestamp} 毫秒`,
                  )
                } else {
                  await updateData(
                    dataCols.map((col) => {
                      if (variable_names.includes(col.name)) {
                        return {
                          ...col,
                          missingMethod: method,
                          missingRefer: reference_variable,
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
                      .join('、')} 设置插值方法, 用时 ${Date.now() - timestamp} 毫秒`,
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
          {done ? '已设置插值方法' : '确认设置插值方法'}
        </Button>
      </div>
    </>
  )
}
