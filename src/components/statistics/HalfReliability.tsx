import { Form } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  halfReliabilityReport,
  type HalfReliabilityOptions as Option,
} from '../../lib/calculates/reliabilityReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function HalfReliability() {
  const tr = useText()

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
            label={tr('前一半变量', 'First half')}
            name="variablesA"
            extra={tr(
              '前后两半请选择相同数量且不重复的题目',
              'Choose equal numbers of distinct items for each half',
            )}
            rules={[{ required: true, message: tr('请选择变量', 'Select variables') }]}
          >
            <VariableSelect
              placeholder={tr('请选择变量', 'Select variables')}
              mode="multiple"
              kind="numeric"
            />
          </Form.Item>
          <Form.Item
            label={tr('后一半变量', 'Second half')}
            name="variablesB"
            dependencies={['variablesA']}
            rules={[
              { required: true, message: tr('请选择变量', 'Select variables') },
              ({ getFieldValue }) => ({
                validator(_, value?: string[]) {
                  const first: string[] | undefined = getFieldValue('variablesA')
                  if (!first?.length || !value?.length) return Promise.resolve()
                  if (value.some((name) => first.includes(name)))
                    return Promise.reject(tr('前后两半变量有重复', 'The two halves share items'))
                  if (value.length !== first.length)
                    return Promise.reject(
                      tr('前后两半题数须相等', 'Both halves need the same number of items'),
                    )
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择变量', 'Select variables')}
              mode="multiple"
              kind="numeric"
            />
          </Form.Item>
          <Form.Item label={tr('分组变量（可选）', 'Grouping variable (optional)')} name="group">
            <VariableSelect
              kind="group"
              placeholder={tr('请选择变量', 'Select variables')}
              allowClear
            />
          </Form.Item>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
