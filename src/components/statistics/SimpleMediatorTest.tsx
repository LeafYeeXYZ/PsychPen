import { Collapse, Form, InputNumber, Tag } from 'antd'
import { useEffect, useState, useRef } from 'react'

import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { runMediation } from '../../lib/calculates/runMediation'
import { numericValue } from '../../lib/checkers'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 自变量 */
  x: string
  /** 中介变量 */
  m: string
  /** 因变量 */
  y: string
  /** Bootstrap 重抽样次数 */
  B: number
}

export function SimpleMediatorTest() {
  const dataRows = useData((state) => state.dataRows)
  const messageApi = useStates((state) => state.messageApi)
  const setStatResult = useStates((state) => state.setStatResult)

  const pending = useRef<AbortController | null>(null)
  useEffect(() => {
    setStatResult('')
    return () => pending.current?.abort()
  }, [setStatResult])
  const [disabled, setDisabled] = useState<boolean>(false)
  const handleCalculate = async (values: Option) => {
    const controller = new AbortController()
    pending.current = controller
    try {
      messageApi?.loading({ key: 'mediation', content: '正在进行 Bootstrap 重抽样…', duration: 0 })
      const { x, m, y, B } = values
      const timestamp = Date.now()
      const filteredRows = dataRows.filter((row) =>
        [x, m, y].every((variable) => typeof row[variable] === 'number'),
      )
      const xData = filteredRows.map((row) => numericValue(row[x]))
      const mData = filteredRows.map((row) => numericValue(row[m]))
      const yData = filteredRows.map((row) => numericValue(row[y]))
      setStatResult(
        await runMediation(
          {
            x,
            m,
            y,
            B,
            N: filteredRows.length,
            xData,
            mData,
            yData,
          },
          controller.signal,
        ),
      )

      messageApi?.success(`数据处理完成, 用时 ${Date.now() - timestamp} 毫秒`)
    } catch (error) {
      if (controller.signal.aborted) return

      messageApi?.error(`数据处理失败: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      pending.current = null
      messageApi?.destroy('mediation')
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
          initialValues={{ B: 5000 }}
        >
          <div className="mb-4">
            <Collapse
              items={[
                {
                  key: 'smm',
                  label: '简单中介效应模型示意图 (点击展开)',
                  children: <img src="/smm.png" alt="simple mediator model" className="w-full" />,
                },
              ]}
            />
          </div>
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
                  if (value === getFieldValue('m') || value === getFieldValue('y')) {
                    return Promise.reject('自变量、中介变量、因变量不能相同')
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
                中介变量{' '}
                <Tag color="green" variant="outlined">
                  M
                </Tag>
              </span>
            }
            name="m"
            rules={[
              { required: true, message: '请选择中介变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('x') || value === getFieldValue('y')) {
                    return Promise.reject('自变量、中介变量、因变量不能相同')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择中介变量" kind="numeric" />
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
                  if (value === getFieldValue('x') || value === getFieldValue('m')) {
                    return Promise.reject('自变量、中介变量、因变量不能相同')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择因变量" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="Bootstrap 抽样次数"
            name="B"
            rules={[{ required: true, message: '请输入 Bootstrap 抽样次数' }]}
          >
            <InputNumber
              mode="spinner"
              className="w-full!"
              min={100}
              precision={0}
              max={100000}
              step={100}
              placeholder="请输入"
            />
          </Form.Item>
          <ReportActions onCancel={disabled ? () => pending.current?.abort() : undefined} />
        </Form>
      </div>

      <Report />
    </div>
  )
}
