import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  ksReport,
  kurtosisReport,
  leveneReport,
  type SampleOptions,
} from '../../lib/calculates/testReports'
import { Form, Field, Watch } from '../controls/Form'
import { RadioGroup } from '../controls/Inputs'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

const reports = { ks: ksReport, kurtosis: kurtosisReport, levene: leveneReport }

export function SampleTest({ kind }: { kind: keyof typeof reports }) {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<SampleOptions>(reports[kind])
  const levene = kind === 'levene'
  return (
    <div className="component-main">
      <FormPanel>
        <Form<SampleOptions>
          onFinish={onFinish}
          initialValues={{ type: 'paired', center: 'mean', ...initialValues }}
          disabled={disabled}
        >
          <Field
            name="type"
            label={tr('待检验变量类型', 'Variable type')}
            rules={[
              { required: true, message: tr('请选择待检验变量类型', 'Select a variable type') },
            ]}
          >
            <RadioGroup
              options={[
                { value: 'paired', label: tr('被试内变量', 'By variable') },
                { value: 'independent', label: tr('被试间变量', 'By group') },
              ]}
            />
          </Field>
          <Watch name="type">
            {(choice) =>
              choice === 'paired' ? (
                <Field
                  label={
                    levene
                      ? tr('选择变量(至少两个)', 'Select at least two variables')
                      : tr('变量(可多选)', 'Variables')
                  }
                  name="variables"
                  rules={[
                    { required: true, message: tr('请选择变量', 'Select variables') },
                    {
                      type: 'array',
                      min: levene ? 2 : 1,
                      message: levene
                        ? tr('至少选择两个变量', 'Select at least two variables')
                        : tr('请选择变量', 'Select variables'),
                    },
                  ]}
                >
                  <VariableSelect
                    placeholder={tr('请选择变量', 'Select variables')}
                    mode="multiple"
                    kind="numeric"
                  />
                </Field>
              ) : (
                <>
                  <Field
                    label={tr('数据变量', 'Data variable')}
                    name="variable"
                    rules={[
                      { required: true, message: tr('请选择数据变量', 'Select a data variable') },
                    ]}
                  >
                    <VariableSelect
                      placeholder={tr('请选择数据变量', 'Select a data variable')}
                      kind="numeric"
                    />
                  </Field>
                  <Field
                    label={tr('分组变量', 'Grouping variable')}
                    name="group"
                    rules={[
                      {
                        required: true,
                        message: tr('请选择分组变量', 'Select a grouping variable'),
                      },
                    ]}
                  >
                    <VariableSelect
                      placeholder={tr('请选择分组变量', 'Select a grouping variable')}
                      kind="group"
                    />
                  </Field>
                </>
              )
            }
          </Watch>
          {levene && (
            <Field
              name="center"
              label={tr('中心化方法', 'Centering method')}
              rules={[
                { required: true, message: tr('请选择中心化方法', 'Choose a centering method') },
              ]}
            >
              <RadioGroup
                options={[
                  { value: 'mean', label: tr('均值', 'Mean') },
                  { value: 'median', label: tr('中位数', 'Median') },
                ]}
              />
            </Field>
          )}
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>
      <Report />
    </div>
  )
}
