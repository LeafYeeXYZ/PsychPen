import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import { type PearsonOptions as Option } from '../../lib/calculates/analysisOptions'
import { pearsonAnalysis } from '../../lib/calculates/analysisReports'
import { Form, Field } from '../controls/Form'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { CorrelationFields } from '../widgets/TestInputs'
import { VariableSelect } from '../widgets/VariableSelect'
import { PermutationFields, permutationInitial } from './PermutationFields'

export function PearsonCorrelationTest() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(pearsonAnalysis)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          onFinish={onFinish}
          initialValues={{
            alpha: 0.05,
            correction: 'none',
            missing: 'listwise',
            ...permutationInitial(),
            ...initialValues,
          }}
          disabled={disabled}
        >
          <Field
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
          </Field>
          <PermutationFields correlation />
          <CorrelationFields />
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
