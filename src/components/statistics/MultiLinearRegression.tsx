import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  regressionKeys,
  regressionLabels,
  type MultiLinearOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { multiLinearAnalysis } from '../../lib/calculates/multiLinearReport'
import { Form, Field } from '../controls/Form'
import { differentFrom } from '../controls/formStore'
import { Select } from '../controls/Select'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function MultiLinearRegression() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(multiLinearAnalysis)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          onFinish={onFinish}
          disabled={disabled}
          initialValues={{
            method: 'standard',
            ...initialValues,
          }}
        >
          <Field
            label={tr('自变量 X（可多选）', 'Predictors (X)')}
            name="x"
            rules={[
              { required: true, message: tr('请选择自变量', 'Choose predictors') },
              differentFrom(
                ['y'],
                tr('自变量和因变量相同，请另选一列', 'Choose different predictors and outcome'),
              ),
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择自变量', 'Choose predictors')}
              mode="multiple"
              kind="numeric"
            />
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
          <Field
            label={tr('回归方式', 'Entry method')}
            name="method"
            rules={[{ required: true, message: tr('请选择回归方式', 'Choose an entry method') }]}
          >
            <Select
              className="w-full"
              placeholder={tr('请选择回归方式', 'Choose an entry method')}
              options={regressionKeys.map((value) => ({
                value,
                label: regressionLabels(tr)[value],
              }))}
            />
          </Field>
          <p className="field-note">
            {tr(
              '逐步回归的加入和剔除标准为 p < 0.05',
              'Stepwise selection retains predictors with p < 0.05.',
            )}
            <br />
            {tr(
              '若要一次加入多个变量，请在方法菜单选择「分块回归」',
              'Use hierarchical regression to enter several predictors in one step',
            )}
          </p>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
