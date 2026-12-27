import { Form } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import {
  halfReliabilityReport,
  type HalfReliabilityOptions as Option,
} from '../../lib/calculates/reliabilityReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function HalfReliability() {
  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(halfReliabilityReport)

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
          initialValues={initialValues}
        >
          <Form.Item
            label="前一半变量"
            name="variablesA"
            extra="前后两半请选择相同数量且不重复的题目"
            rules={[{ required: true, message: '请选择变量' }]}
          >
            <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="后一半变量"
            name="variablesB"
            dependencies={['variablesA']}
            rules={[
              { required: true, message: '请选择变量' },
              ({ getFieldValue }) => ({
                validator(_, value?: string[]) {
                  const first: string[] | undefined = getFieldValue('variablesA')
                  if (!first?.length || !value?.length) return Promise.resolve()
                  if (value.some((name) => first.includes(name)))
                    return Promise.reject('前后两半变量不能重复')
                  if (value.length !== first.length) return Promise.reject('前后两半题数须相等')
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item label="分组变量（可选）" name="group">
            <VariableSelect kind="group" placeholder="请选择变量" allowClear />
          </Form.Item>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
