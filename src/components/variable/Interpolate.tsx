import { useText, useLanguage } from '../../hooks/useLanguage'
import { needsReference, variableOptions } from '../../lib/calculates/variableActions'
import { fieldText } from '../../lib/study/labels'
import { ALLOWED_INTERPOLATION_METHODS } from '../../types'
import { Form, Field, useForm, useWatch } from '../controls/Form'
import { Select } from '../controls/Select'
import { FormPanel } from '../widgets/FormPanel'
import { useVariableUpdate } from './useVariableUpdate'
import { VariableAction, VariableGuide } from './VariableGuide'

type Option = {
  variables: string[]
  method?: ALLOWED_INTERPOLATION_METHODS
  /**
   * Numeric reference column for nearest-neighbor or Lagrange interpolation.
   * 最近邻或拉格朗日插值的数值参考列。
   */
  peer?: string
}

const INTERPOLATE_METHODS = Object.values(ALLOWED_INTERPOLATION_METHODS)

export function Interpolate() {
  const tr = useText()

  const language = useLanguage()
  const { dataCols, disabled, update } = useVariableUpdate()
  const form = useForm<Option>()
  const showReference = needsReference(useWatch('method', form))
  const reference = useWatch('peer', form)
  const targets = useWatch('variables', form)

  return (
    <div className="component-main variable-view">
      <FormPanel>
        <Form<Option>
          form={form}
          onFinish={({ variables, method, peer }) =>
            update({
              kind: 'interpolation',
              names: variables,
              method,
              reference: needsReference(method) ? peer : undefined,
            })
          }

          disabled={disabled}
        >
          <Field
            label={tr('变量（可多选）', 'Variables')}
            name="variables"
            rules={[{ required: true, message: tr('请选择变量', 'Select variables') }]}
          >
            <Select
              className="w-full"
              placeholder={tr('请选择变量', 'Select variables')}
              mode="multiple"
              options={variableOptions(dataCols, 'interpolation', tr)}
            />
          </Field>
          <Field label={tr('插值方法', 'Imputation method')} name="method">
            <Select
              className="w-full"
              placeholder={tr('选择方法，留空可清除', 'Leave blank to clear')}
              allowClear
              options={INTERPOLATE_METHODS.map((method) => ({
                label: fieldText(method, language),
                value: method,
              }))}
            />
          </Field>
          {showReference && (
            <Field
              label={tr('插值参考变量', 'Reference variable')}
              name="peer"
              clearOnUnmount
              rules={[
                {
                  required: true,
                  message: tr('请选择插值参考变量', 'Choose an imputation reference'),
                },
              ]}
            >
              <Select
                className="w-full"
                placeholder={tr('请选择插值参考变量', 'Choose an imputation reference')}
                allowClear
                options={variableOptions(dataCols, 'reference', tr).filter(
                  ({ value }) => !targets?.includes(value),
                )}
              />
            </Field>
          )}
          <VariableAction disabled={disabled}>
            {tr('应用插值设置', 'Apply imputation')}
          </VariableAction>
        </Form>
      </FormPanel>
      <VariableGuide kind="interpolation" cols={dataCols} targets={targets} reference={reference}>
        <h2>{tr('如何选择插值方法', 'Choosing an imputation method')}</h2>
        <p>
          {tr(
            '均值和中位数使用该列的有效值。最临近点和拉格朗日插值还需要数值参考变量。插值基于整列有效配对，不会按被试自动分组',
            'Mean and median use valid values in the column. Nearest neighbor and Lagrange interpolation use valid pairs across the entire column and a numeric reference.',
          )}
        </p>
        <p>
          {tr(
            '留空并应用可清除所选变量的插值设置',
            'Leave the method blank and apply to clear imputation for the selected columns.',
          )}
        </p>
      </VariableGuide>
    </div>
  )
}
