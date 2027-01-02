import { useText, useLanguage } from '../../hooks/useLanguage'
import { variableOptions } from '../../lib/calculates/variableActions'
import { fieldText } from '../../lib/study/labels'
import { ALLOWED_DISCRETE_METHODS } from '../../types'
import { Form, Field, useForm, useWatch } from '../controls/Form'
import { NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { FormPanel } from '../widgets/FormPanel'
import { useVariableUpdate } from './useVariableUpdate'
import { VariableAction, VariableGuide } from './VariableGuide'

type Option = {
  variables: string[]
  /** Transformations to apply to each source variable. 对每个源变量应用的变换。 */
  subVars?: string[]

  discretizeMethod?: ALLOWED_DISCRETE_METHODS
  discretizeGroups?: number
}

export function SubVariables() {
  const tr = useText()

  const language = useLanguage()
  const options = [
    { value: 'standard', label: tr('标准化', 'Standardize') },
    { value: 'center', label: tr('中心化', 'Center') },
    { value: 'discretize', label: tr('离散化', 'Discretize') },
  ]
  const { dataCols, disabled, update } = useVariableUpdate()
  const form = useForm<Option>()
  const targets = useWatch('variables', form)
  const showDiscretize = useWatch('subVars', form)?.includes('discretize')

  function onFinish({ variables, subVars, discretizeMethod, discretizeGroups }: Option) {
    update({
      kind: 'subVariables',
      names: variables,
      subVars: subVars?.length
        ? {
            standard: subVars.includes('standard'),
            center: subVars.includes('center'),
            discrete:
              subVars.includes('discretize') && discretizeMethod && discretizeGroups !== undefined
                ? { method: discretizeMethod, groups: discretizeGroups }
                : undefined,
          }
        : undefined,
    })
  }

  return (
    <div className="component-main variable-view">
      <FormPanel>
        <Form<Option> form={form} onFinish={onFinish} disabled={disabled}>
          <Field
            label={tr('源变量（可多选）', 'Source variables')}
            name="variables"
            rules={[{ required: true, message: tr('请选择变量', 'Select variables') }]}
          >
            <Select
              className="w-full"
              placeholder={tr('请选择变量', 'Select variables')}
              mode="multiple"
              options={variableOptions(dataCols, 'subVariables', tr)}
            />
          </Field>
          <Field label={tr('生成子变量（可多选）', 'Transformations')} name="subVars">
            <Select
              mode="multiple"
              className="w-full"
              placeholder={tr('留空则清除本页设置', 'Leave blank to clear these transformations')}
              options={options}
            />
          </Field>
          {showDiscretize && (
            <Field label={tr('离散化方法和分组数', 'Method and number of groups')}>
              <div className="field-row">
                <Field
                  compact
                  name="discretizeMethod"
                  rules={[
                    {
                      required: true,
                      message: tr('请选择离散化方法', 'Select a discretization method'),
                    },
                  ]}
                >
                  <Select
                    className="w-full"
                    placeholder={tr('请选择离散化方法', 'Select a discretization method')}
                    options={Object.values(ALLOWED_DISCRETE_METHODS).map((value) => ({
                      value,
                      label: fieldText(value, language),
                    }))}
                  />
                </Field>
                <span className="field-addon text-nowrap">{tr('离散为', 'Split into')}</span>
                <Field
                  compact
                  name="discretizeGroups"
                  rules={[
                    {
                      required: true,
                      message: tr('请输入离散化分组数', 'Enter the number of groups'),
                    },
                  ]}
                >
                  <NumberInput
                    className="w-full!"
                    placeholder={tr('请输入', 'Enter')}
                    min={2}
                    integer
                    aria-label={tr('分组数', 'Number of groups')}
                  />
                </Field>
                <span className="field-addon text-nowrap">{tr('组', 'groups')}</span>
              </div>
            </Field>
          )}
          <VariableAction disabled={disabled}>
            {tr('应用子变量设置', 'Apply transformations')}
          </VariableAction>
        </Form>
      </FormPanel>
      <VariableGuide kind="subVariables" cols={dataCols} targets={targets}>
        <h2>{tr('如何转换变量', 'Transform variables')}</h2>
        <p>
          <strong>{tr('中心化', 'Center')}</strong>　
          {tr(
            '原始得分减去均值，保留原来的计量单位',
            'Subtract the mean to keep the original units.',
          )}
        </p>
        <p>
          <strong>{tr('标准化', 'Standardize')}</strong>　
          {tr(
            '将中心化得分除以标准差，用标准差为单位比较不同量尺',
            'Divide the centered score by its standard deviation to compare scales.',
          )}
        </p>
        <p>
          <strong>{tr('离散化', 'Discretize')}</strong>　
          {tr(
            '按等宽、等频或聚类生成分组。重新离散化会替换所选源变量已有的离散列',
            'Create equal-width, equal-frequency or k-means groups. Reapplying replaces the grouped column.',
          )}
        </p>
        <p>
          {tr(
            '添加子变量会保留其他类型的转换。留空并应用可清除本页设置，虚拟编码不受影响。',
            'Other transformations are kept. Apply an empty selection to clear these transformations. Dummy coding is unaffected.',
          )}
        </p>
      </VariableGuide>
    </div>
  )
}
