import { Form, Tag } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { oneLinearReport, type OneLinearOptions } from '../../lib/calculates/testReports'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function OneLinearRegression() {
  const { disabled, onFinish, initialValues } = useAnalysis<OneLinearOptions>(oneLinearReport)
  return (
    <div className="component-main">
      <div className="component-form">
        <Form<OneLinearOptions>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={onFinish}
          autoComplete="off"
          disabled={disabled}
          initialValues={initialValues}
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
