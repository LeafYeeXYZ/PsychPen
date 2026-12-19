import { Form } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { type PearsonOptions as Option } from '../../lib/calculates/analysisOptions'
import { pearsonReport } from '../../lib/calculates/analysisReports'
import { Report, ReportActions } from '../widgets/Report'
import { SignificanceInput } from '../widgets/TestInputs'
import { VariableSelect } from '../widgets/VariableSelect'

export function PearsonCorrelationTest() {
  const { disabled, onFinish, initialValues } = useAnalysis<Option>(pearsonReport)
  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={onFinish}
          autoComplete="off"
          initialValues={{
            alpha: 0.05,
            ...initialValues,
          }}
          disabled={disabled}
        >
          <Form.Item
            label="选择变量(至少两个)"
            name="variable"
            rules={[
              { required: true, message: '请选择变量' },
              { type: 'array', min: 2, message: '至少选择两个变量' },
            ]}
          >
            <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item label="显著性水平 (α)" htmlFor="alpha">
            <SignificanceInput />
          </Form.Item>
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
