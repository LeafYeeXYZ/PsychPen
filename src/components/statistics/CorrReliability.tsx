import { Form } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import {
  corrReliabilityReport,
  type CorrReliabilityOptions as Option,
} from '../../lib/calculates/reliabilityReports'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function CorrReliability() {
  const { disabled, onFinish, initialValues } = useAnalysis<Option>(corrReliabilityReport)

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={onFinish}
          autoComplete="off"
          disabled={disabled}
          initialValues={initialValues}
        >
          <Form.Item
            label="待检验变量(两个)"
            name="variables"
            rules={[
              { required: true, message: '请选择变量' },
              { type: 'array', min: 2, max: 2, message: '请选择两个变量' },
            ]}
          >
            <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item label="分组变量(可选)" name="group">
            <VariableSelect kind="group" placeholder="请选择变量" allowClear />
          </Form.Item>
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
