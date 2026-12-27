import { Form } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { correlationCorrections } from '../../lib/calculates/adjust'
import { type PearsonOptions as Option } from '../../lib/calculates/analysisOptions'
import { pearsonAnalysis } from '../../lib/calculates/analysisReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { SignificanceInput } from '../widgets/TestInputs'
import { VariableSelect } from '../widgets/VariableSelect'
import { Choice } from './AnalysisForm'

export function PearsonCorrelationTest() {
  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(pearsonAnalysis)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          autoComplete="off"
          initialValues={{
            alpha: 0.05,
            correction: 'none',
            ...initialValues,
          }}
          disabled={disabled}
        >
          <Form.Item
            label="选择变量（至少两个）"
            name="variable"
            rules={[
              { required: true, message: '请选择变量' },
              { type: 'array', min: 2, message: '至少选择两个变量' },
            ]}
          >
            <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item label="显著性水平（α）" htmlFor="alpha">
            <SignificanceInput />
          </Form.Item>
          <Choice name="correction" label="多重比较校正" options={correlationCorrections} />
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
