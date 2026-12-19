import { Form } from 'antd'
import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { numericValue } from '../../lib/checkers'
import { PearsonCorrTest } from '../../lib/statistics'
import { markP, markS, sleep } from '../../lib/utils.ts'
import { Report, ReportActions } from '../widgets/Report'
import { SignificanceInput } from '../widgets/TestInputs'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 变量名 */
  variable: string[]
  /** 显著性水平 */
  alpha: number
}
type Result = {
  data: {
    peer: string[]
    r: string
    r2: string
    p: string
    t: string
    df: number
    ci: string
  }[]
} & Option

export function PearsonCorrelationTest() {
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
      const { variable, alpha } = values
      const filteredRows = dataRows.filter((row) =>
        variable.every((columnName) => typeof row[columnName] === 'number'),
      )
      const results: Result['data'] = []
      for (let i = 0; i < variable.length - 1; i++) {
        for (let j = i + 1; j < variable.length; j++) {
          const data = [variable[i], variable[j]].map((columnName) =>
            filteredRows.map((row) => numericValue(row[columnName])),
          )
          const result = new PearsonCorrTest(data[0], data[1], alpha)
          results.push({
            peer: [values.variable[i], values.variable[j]],
            r2: markS(result.r2, result.p),
            r: markS(result.r, result.p),
            t: markS(result.t, result.p),
            p: markP(result.p),
            df: result.df,
            ci: result.ci ? `[${markS(result.ci[0])}, ${markS(result.ci[1])}]` : '需至少四对',
          })
        }
      }
      setStatResult(`
## 1 Pearson 相关系数检验

对变量${variable.map((v) => `"${v}"`).join(', ')}进行 Pearson 相关系数检验. 原假设 (H<sub>0</sub>) 为"两个变量的相关系数等于零"; 显著性水平 (α) 为 ${alpha}.

结果如表 1 所示.

> 表 1 - Pearson 相关系数检验结果

| 变量A | 变量B | 相关系数(r) | 测定系数(r²) | ${markS(100 - alpha * 100)}%置信区间 | t | p | 自由度 |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
${results
  .map(
    (row) =>
      `| ${row.peer[0]} | ${row.peer[1]} | ${row.r} | ${row.r2} | ${row.ci} | ${row.t} | ${row.p} | ${row.df} |`,
  )
  .join('\n')}

## 2 相关系数矩阵

绘制变量${variable.map((v) => `"${v}"`).join(', ')}的相关系数矩阵.

结果如表 2 所示.

> 表 2 - 相关系数矩阵

|  | ${variable.join(' | ')} |
| :---: | ${variable.map(() => ' :---: ').join(' | ')} |
${variable
  .map(
    (variableA, indexA) =>
      `| ${variableA} | ${variable
        .map((variableB, indexB) =>
          indexA === indexB
            ? '-'
            : results.find((row) => row.peer.includes(variableA) && row.peer.includes(variableB))
                ?.r,
        )
        .join(' | ')} |`,
  )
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
          initialValues={{
            alpha: 0.05,
          }}
          disabled={disabled}
        >
          <Form.Item
            label="选择变量(至少两个)"
            name="variable"
            rules={[
              { required: true, message: '请选择变量' },
              { type: 'array', min: 2, message: '至少选择两个变量' },
            ]}
          >
            <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item label="显著性水平 (α)" htmlFor="alpha">
            <SignificanceInput />
          </Form.Item>
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
