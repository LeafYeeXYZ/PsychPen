import { Form } from 'antd'
import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { numericValue } from '../../lib/checkers'
import { HalfRealiability } from '../../lib/statistics'
import { markS, sleep } from '../../lib/utils.ts'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 前一半变量名 */
  variablesA: string[]
  /** 后一半变量名 */
  variablesB: string[]
  /** 分组变量 */
  group?: string
}

export function HalfReliability() {
  const dataRows = useData((state) => state.dataRows)
  const isLargeData = useData((state) => state.isLargeData)
  const messageApi = useStates((state) => state.messageApi)
  const setStatResult = useStates((state) => state.setStatResult)

  useEffect(() => {
    setStatResult('')
  }, [setStatResult])
  const [disabled, setDisabled] = useState<boolean>(false)
  const handleCalculate = async (values: Option) => {
    try {
      messageApi?.loading('正在处理数据...', 0)
      if (isLargeData) await sleep()
      const timestamp = Date.now()
      const { variablesA, variablesB, group } = values
      const filteredRows = dataRows.filter(
        (row) =>
          (!group || row[group] !== undefined) &&
          variablesA.concat(variablesB).every((variable) => typeof row[variable] === 'number'),
      )
      const firstHalf = variablesA.map((variable) =>
        filteredRows.map((row) => numericValue(row[variable])),
      )
      const lastHalf = variablesB.map((variable) =>
        filteredRows.map((row) => numericValue(row[variable])),
      )
      const m = new HalfRealiability(
        firstHalf,
        lastHalf,
        typeof group === 'string' ? filteredRows.map((row) => String(row[group])) : undefined,
      )
      setStatResult(`
## 1 分半信度分析

进行分半信度分析, 前半部分题目包括${variablesA.map((v) => `"${v}"`).join('、')}, 后半部分题目包括${variablesB.map((v) => `"${v}"`).join('、')}. ${
        group ? `分组变量为"${group}".` : ''
      }

结果如表 1 所示.

> 表 1 - 分半信度分析结果

| 分组 | 前半部分题目数 | 后半部分题目数 | 修正后相关系数(r<sub>xx</sub>) |
| :---: | :---: | :---: | :---: |
${m.r
  .map((r, i) => {
    return `| ${m.group[i]} | ${variablesA.length} | ${variablesB.length} | ${markS(r)} |`
  })
  .join('\n')}
			`)
      messageApi?.destroy()
      messageApi?.success(`数据处理完成, 用时 ${Date.now() - timestamp} 毫秒`)
    } catch (error) {
      messageApi?.destroy()
      messageApi?.error(`数据处理失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={(values) => submit(setDisabled, handleCalculate, values)}
          autoComplete="off"
          disabled={disabled}
        >
          <Form.Item
            label="前一半变量"
            name="variablesA"
            rules={[
              { required: true, message: '请选择变量' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (
                    value?.some((variable: string) =>
                      getFieldValue('variablesB')?.includes(variable),
                    )
                  ) {
                    return Promise.reject('前后两半变量不能重复')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="后一半变量"
            name="variablesB"
            rules={[
              { required: true, message: '请选择变量' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (
                    value?.some((variable: string) =>
                      getFieldValue('variablesA')?.includes(variable),
                    )
                  ) {
                    return Promise.reject('前后两半变量不能重复')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item label="分组变量(可选)" name="group">
            <VariableSelect kind="group" placeholder="请选择变量" allowClear />
          </Form.Item>
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
