import { Form, Select } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import {
  postHocKeys,
  postHocLabels,
  type OneWayAnovaOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { oneWayAnovaReport } from '../../lib/calculates/analysisReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function OneWayANOVA() {
  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(oneWayAnovaReport)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          initialValues={initialValues}
          autoComplete="off"
          disabled={disabled}
        >
          <Form.Item
            label="因变量"
            name="value"
            rules={[
              { required: true, message: '请选择因变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('group')) {
                    return Promise.reject('因变量和分组变量相同，请另选一列')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择因变量" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="分组变量"
            name="group"
            rules={[
              { required: true, message: '请选择分组变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('value')) {
                    return Promise.reject('因变量和分组变量相同，请另选一列')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择分组变量" kind="group" />
          </Form.Item>
          <Form.Item label="事后检验（可多选或留空）" name="method">
            <Select
              className="w-full"
              placeholder="请选择事后检验方法"
              mode="multiple"
              options={postHocKeys.map((value) => ({ value, label: postHocLabels[value] }))}
            />
          </Form.Item>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
