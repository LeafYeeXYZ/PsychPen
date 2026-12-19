import { Form } from 'antd'
import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { numericValue } from '../../lib/checkers'
import { CorrRealiability } from '../../lib/statistics'
import { markS, sleep } from '../../lib/utils.ts'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 变量名 */
  variables: [string, string]
  /** 分组变量 */
  group?: string
}

export function CorrReliability() {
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
      const filteredRows = dataRows.filter(
        (row) =>
          (!values.group || row[values.group] !== undefined) &&
          values.variables.every((variable) => typeof row[variable] === 'number'),
      )
      const x1 = filteredRows.map((row) => numericValue(row[values.variables[0]]))
      const x2 = filteredRows.map((row) => numericValue(row[values.variables[1]]))
      const g = values.group
      const group = g ? filteredRows.map((row) => String(row[g])) : undefined
      const m = new CorrRealiability(x1, x2, group)
      setStatResult(`
## 1 重测信度/复本信度分析

对前后测变量"${values.variables[0]}"和"${values.variables[1]}"进行重测信度/复本信度分析 (即皮尔逊相关系数)${group ? `, 分组变量为"${g}"` : ''}.

结果如表 1 所示.

> 表 1 - 重测信度/复本信度分析结果

| 分组 | 相关系数(r<sub>xx</sub>) | 测定系数(r<sub>xx</sub><sup>2</sup>) |
| :---: | :---: | :---: |
${m.r.map((_, i) => `| ${m.group[i]} | ${markS(m.r[i])} | ${markS(m.r2[i])} |`).join('\n')}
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
            label="待检验变量(两个)"
            name="variables"
            rules={[
              { required: true, message: '请选择变量' },
              { type: 'array', min: 2, max: 2, message: '请选择两个变量' },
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
