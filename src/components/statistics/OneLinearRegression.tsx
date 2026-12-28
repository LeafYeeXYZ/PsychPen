import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import { oneLinearAnalysis, type OneLinearOptions } from '../../lib/calculates/testReports'
import { Form, Field } from '../controls/Form'
import { differentFrom } from '../controls/formStore'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function OneLinearRegression() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } =
    useAnalysis<OneLinearOptions>(oneLinearAnalysis)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<OneLinearOptions>
          onFinish={onFinish}
          disabled={disabled}
          initialValues={initialValues}
        >
          <Field
            label={tr('自变量 X', 'Predictor (X)')}
            name="x"
            rules={[
              { required: true, message: tr('请选择自变量', 'Choose predictors') },
              differentFrom(
                ['y'],
                tr('自变量和因变量相同，请另选一列', 'Choose different predictors and outcome'),
              ),
            ]}
          >
            <VariableSelect placeholder={tr('请选择自变量', 'Choose predictors')} kind="numeric" />
          </Field>
          <Field
            label={tr('因变量 Y', 'Outcome (Y)')}
            name="y"
            rules={[
              { required: true, message: tr('请选择因变量', 'Choose an outcome') },
              differentFrom(
                ['x'],
                tr('自变量和因变量相同，请另选一列', 'Choose different predictors and outcome'),
              ),
            ]}
          >
            <VariableSelect placeholder={tr('请选择因变量', 'Choose an outcome')} kind="numeric" />
          </Field>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
