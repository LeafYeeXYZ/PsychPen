import { Form, Select } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import {
  postHocKeys,
  postHocLabels,
  type OneWayAnovaOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { oneWayAnovaReport } from '../../lib/calculates/analysisReports'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function OneWayANOVA() {
  const { disabled, onFinish, initialValues } = useAnalysis<Option>(oneWayAnovaReport)
  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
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
                    return Promise.reject('因变量和分组变量不能相同')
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
                    return Promise.reject('因变量和分组变量不能相同')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择分组变量" kind="group" />
          </Form.Item>
          <Form.Item label="事后检验方法(可多选/留空)" name="method">
            <Select
              className="w-full"
              placeholder="请选择事后检验方法"
              mode="multiple"
              options={postHocKeys.map((value) => ({ value, label: postHocLabels[value] }))}
            />
          </Form.Item>
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
