import { Form } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import { correlationCorrections } from '../../lib/calculates/adjust'
import { type PearsonOptions as Option } from '../../lib/calculates/analysisOptions'
import { pearsonAnalysis } from '../../lib/calculates/analysisReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { SignificanceInput } from '../widgets/TestInputs'
import { VariableSelect } from '../widgets/VariableSelect'
import { Choice } from './AnalysisForm'

export function PearsonCorrelationTest() {
  const tr = useText()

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
            label={tr('选择变量（至少两个）', 'Variables (at least two)')}
            name="variable"
            rules={[
              { required: true, message: tr('请选择变量', 'Select variables') },
              {
                type: 'array',
                min: 2,
                message: tr('至少选择两个变量', 'Select at least two variables'),
              },
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择变量', 'Select variables')}
              mode="multiple"
              kind="numeric"
            />
          </Form.Item>
          <Form.Item label={tr('显著性水平（α）', 'Significance level (α)')} htmlFor="alpha">
            <SignificanceInput />
          </Form.Item>
          <Choice
            name="correction"
            label={tr('多重比较校正', 'Multiple comparisons')}
            options={correlationCorrections(tr)}
          />
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
