import { Form, Tag } from 'antd'
import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { numericValue } from '../../lib/checkers'
import { LinearRegressionOne } from '../../lib/statistics'
import { markP, markS, sleep } from '../../lib/utils.ts'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** x 变量 */
  x: string
  /** y 变量 */
  y: string
}

export function oneLinearRegressionCalculator(config: {
  x: string
  y: string
  xData: number[]
  yData: number[]
}) {
  const { x, y, xData, yData } = config
  const m = new LinearRegressionOne(xData, yData)
  return `
## 1 一元线性回归

对自变量 (x) "${x}"和因变量 (y) "${y}"进行一元线性回归分析. 原假设 (H<sub>0</sub>) 为"斜率 = 0"; 显著性水平 (α) 为 0.05. 最终模型为 y = ${markS(m.b0)} + ${markS(m.b1)} * x.

结果如表 1 和表 2 所示.

> 表 1 - 一元线性回归模型

| a (截距) | b (斜率) | F | t | p | 测定系数 (R²) |
| :---: | :---: | :---: | :---: | :---: | :---: |
| ${markS(m.b0)} | ${markS(m.b1)} | ${markS(m.F, m.p)} | ${markS(m.t, m.p)} | ${markP(m.p)} | ${markS(m.r2)} |

> 表 2 - 模型细节

| 误差项 | 自由度 (df) | 平方和 (SS) | 均方 (MS) |
| :---: | :---: | :---: | :---: |
| 总和 (T) | ${m.dfT} | ${markS(m.SSt)} | ${markS(m.SSt / m.dfT)} |
| 回归 (R) | ${m.dfR} | ${markS(m.SSr)} | ${markS(m.SSr / m.dfR)} |
| 残差 (E) | ${m.dfE} | ${markS(m.SSe)} | ${markS(m.SSe / m.dfE)} |

## 2 描述统计

对自变量"${x}"和因变量"${y}"进行描述统计分析. 

结果如表 3 所示.

> 表 3 - 描述统计

| 变量 | 均值 | 标准差 |
| :---: | :---: | :---: |
| ${x} | ${markS(m.xMean)} | ${markS(m.xStd)} |
| ${y} | ${markS(m.yMean)} | ${markS(m.yStd)} |
			`
}

export function OneLinearRegression() {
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
      const { x, y } = values
      const filteredRows = dataRows.filter((row) =>
        [x, y].every((variable) => typeof row[variable] === 'number'),
      )
      const xData = filteredRows.map((row) => numericValue(row[x]))
      const yData = filteredRows.map((row) => numericValue(row[y]))
      setStatResult(
        oneLinearRegressionCalculator({
          x,
          y,
          xData,
          yData,
        }),
      )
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
          initialValues={{
            optimizer: 'adam',
          }}
        >
          <Form.Item
            label={
              <span>
                自变量{' '}
                <Tag color="blue" variant="outlined">
                  X
                </Tag>
              </span>
            }
            name="x"
            rules={[
              { required: true, message: '请选择自变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('y')) {
                    return Promise.reject('自变量和因变量不能相同')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择自变量" kind="numeric" />
          </Form.Item>
          <Form.Item
            label={
              <span>
                因变量{' '}
                <Tag color="blue" variant="outlined">
                  Y
                </Tag>
              </span>
            }
            name="y"
            rules={[
              { required: true, message: '请选择因变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('x')) {
                    return Promise.reject('自变量和因变量不能相同')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择因变量" kind="numeric" />
          </Form.Item>
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
