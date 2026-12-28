import { Form } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  corrReliabilityReport,
  type CorrReliabilityOptions as Option,
} from '../../lib/calculates/reliabilityReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function CorrReliability() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(corrReliabilityReport)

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
            label={tr('待检验变量(两个)', 'Test scores (two columns)')}
            name="variables"
            rules={[
              { required: true, message: tr('请选择变量', 'Select variables') },
              {
                type: 'array',
                min: 2,
                max: 2,
                message: tr('请选择两个变量', 'Choose two variables'),
              },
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
