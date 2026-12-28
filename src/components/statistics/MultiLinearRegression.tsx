import { Form, Select } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import {
  regressionKeys,
  regressionLabels,
  type MultiLinearOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { multiLinearAnalysis } from '../../lib/calculates/multiLinearReport'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function MultiLinearRegression() {
  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(multiLinearAnalysis)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          autoComplete="off"
          disabled={disabled}
          initialValues={{
            method: 'standard',
            ...initialValues,
          }}
        >
          <Form.Item
            label="自变量 X（可多选）"
            name="x"
            rules={[
              { required: true, message: '请选择自变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value?.some((variable: string) => variable === getFieldValue('y'))) {
                    return Promise.reject('自变量和因变量相同，请另选一列')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择自变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="因变量 Y"
            name="y"
            rules={[
              { required: true, message: '请选择因变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (getFieldValue('x')?.some((variable: string) => variable === value)) {
                    return Promise.reject('自变量和因变量相同，请另选一列')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择因变量" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="回归方式"
            name="method"
            rules={[{ required: true, message: '请选择回归方式' }]}
          >
            <Select
              className="w-full"
              placeholder="请选择回归方式"
              options={regressionKeys.map((value) => ({ value, label: regressionLabels[value] }))}
            />
          </Form.Item>
          <p className="field-note">
            逐步回归的加入和剔除标准为 p {'<'} 0.05
            <br />
            若要一次加入多个变量，请在方法菜单选择「分块回归」
          </p>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
