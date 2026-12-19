import { Collapse, Form, InputNumber, Tag } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { mediationReport, type MediationOptions } from '../../lib/calculates/testReports'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function SimpleMediatorTest() {
  const { disabled, onFinish, initialValues, cancel } =
    useAnalysis<MediationOptions>(mediationReport)
  return (
    <div className="component-main">
      <div className="component-form">
        <Form<MediationOptions>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={onFinish}
          autoComplete="off"
          disabled={disabled}
          initialValues={{ B: 5000, ...initialValues }}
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
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </div>

      <Report />
    </div>
  )
}
