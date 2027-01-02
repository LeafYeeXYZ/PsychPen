import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  homoReliabilityReport,
  type HomoReliabilityOptions as Option,
} from '../../lib/calculates/reliabilityReports'
import { Form, Field, Watch } from '../controls/Form'
import { NumberInput, RadioGroup } from '../controls/Inputs'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function HomoReliability() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(homoReliabilityReport)

  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          onFinish={onFinish}
          disabled={disabled}
          initialValues={{ calculateOmega: false, ...initialValues }}
        >
          <Field
            label={tr('量表的所有变量', 'Scale items')}
            name="variables"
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
          <Field label={tr('分组变量（可选）', 'Grouping variable (optional)')} name="group">
            <VariableSelect
              kind="group"
              placeholder={tr('请选择变量', 'Select variables')}
              allowClear
            />
          </Field>
          <Field
            label={tr('Omega 系数', 'McDonald’s omega')}
            name="calculateOmega"
            rules={[
              {
                required: true,
                message: tr('请选择是否计算 Omega 系数', 'Choose whether to estimate omega'),
              },
            ]}
          >
            <RadioGroup
              options={[
                { value: true, label: tr('计算', 'Calculate') },
                { value: false, label: tr('不计算', 'Skip') },
              ]}
            />
          </Field>
          <Watch name="calculateOmega">
            {(choice) =>
              choice === true && (
                <Field label={tr('手动指定 Omega 系数的因子数', 'Number of factors for omega')}>
                  <div className="field-row">
                    <span className="field-addon text-nowrap">{tr('提取', 'Extract')}</span>
                    <Field name="manualNFactors" compact>
                      <NumberInput
                        placeholder={tr('留空自动设置', 'Automatic')}
                        min={1}
                        aria-label={tr('因子数', 'Number of factors')}
                        integer
                        className="w-full!"
                      />
                    </Field>
                    <span className="field-addon text-nowrap">{tr('个因子', 'factors')}</span>
                  </div>
                </Field>
              )
            }
          </Watch>
          <p className="field-note">
            {tr(
              '总 ω 默认按题数提取因子。3 至 4 题取 1 个，5 题取 2 个，6 题及以上取 3 个。单维量表可指定 1 个。',
              'Total ω defaults to 1 factor for 3–4 items, 2 for 5 items and 3 for 6 or more. For a unidimensional scale, set this to 1.',
            )}
          </p>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
