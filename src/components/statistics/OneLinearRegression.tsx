import { Form } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { oneLinearAnalysis, type OneLinearOptions } from '../../lib/calculates/testReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function OneLinearRegression() {
  const { disabled, onFinish, initialValues, cancel } =
    useAnalysis<OneLinearOptions>(oneLinearAnalysis)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<OneLinearOptions>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          autoComplete="off"
          disabled={disabled}
          initialValues={initialValues}
        >
          <Form.Item
            label="自变量 X"
            name="x"
            rules={[
              { required: true, message: '请选择自变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('y')) {
                    return Promise.reject('自变量和因变量相同，请另选一列')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择自变量" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="因变量 Y"
            name="y"
            rules={[
              { required: true, message: '请选择因变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('x')) {
                    return Promise.reject('自变量和因变量相同，请另选一列')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择因变量" kind="numeric" />
          </Form.Item>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
