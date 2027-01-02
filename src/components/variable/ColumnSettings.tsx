import { Check } from 'lucide-react'

import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import {
  needsReference,
  prepareVariableChange,
  targetOptions,
  variableOptions,
  type VariableChange,
} from '../../lib/calculates/variableActions'
import { fieldText } from '../../lib/study/labels'
import { ALLOWED_DISCRETE_METHODS, ALLOWED_INTERPOLATION_METHODS } from '../../types'
import { Form, Field, useForm, useWatch } from '../controls/Form'
import { NumberInput } from '../controls/Inputs'
import { notify } from '../controls/notify'
import { Select } from '../controls/Select'
import { errorMessage, useConfirmChange } from '../study/shared'
import { FormPanel } from '../widgets/FormPanel'
import { VariableGuide } from './VariableGuide'

type Settings = {
  variables: string[]
  missing?: string[]
  method?: ALLOWED_INTERPOLATION_METHODS
  peer?: string
  subVars?: string[]
  discretizeMethod?: ALLOWED_DISCRETE_METHODS
  discretizeGroups?: number
}
type Kind = VariableChange['kind']

function change(kind: Kind, settings: Settings): VariableChange {
  const {
    variables: names,
    missing,
    method,
    peer,
    subVars,
    discretizeMethod,
    discretizeGroups,
  } = settings
  if (kind === 'missing') return { kind, names, values: missing }
  if (kind === 'interpolation')
    return { kind, names, method, reference: needsReference(method) ? peer : undefined }
  return {
    kind,
    names,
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
  }
}

function Transformations() {
  const tr = useText()
  const language = useLanguage()
  const showDiscretize = useWatch<string[]>('subVars')?.includes('discretize')
  const options = [
    { value: 'standard', label: tr('标准化', 'Standardize') },
    { value: 'center', label: tr('中心化', 'Center') },
    { value: 'discretize', label: tr('离散化', 'Discretize') },
  ]

  return (
    <>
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
    </>
  )
}

function ColumnSettings({ kind }: { kind: Kind }) {
  const tr = useText()
  const language = useLanguage()
  const dataCols = useData((s) => s.dataCols)
  const form = useForm<Settings>()
  const targets = useWatch('variables', form) ?? []
  const showReference = needsReference(useWatch('method', form))
  const peer = useWatch('peer', form)
  const reference = showReference ? peer : undefined
  const { ask, disabled, dialog } = useConfirmChange()
  const label = {
    missing: tr('应用缺失值设置', 'Apply missing codes'),
    interpolation: tr('应用插值设置', 'Apply imputation'),
    subVariables: tr('应用子变量设置', 'Apply transformations'),
  }[kind]
  function apply(input: Settings) {
    try {
      const { columns, summary } = prepareVariableChange(dataCols, change(kind, input))
      ask({ label, body: <p>{summary}</p>, action: () => useData.getState().updateData(columns) })
    } catch (error) {
      notify.error(errorMessage(error))
    }
  }
  return (
    <div className="component-main variable-view">
      <FormPanel>
        <Form form={form} onFinish={apply} disabled={disabled}>
          <Field
            label={tr('源变量（可多选）', 'Source variables')}
            name="variables"
            rules={[{ required: true, message: tr('请选择变量', 'Select variables') }]}
          >
            <Select
              className="w-full"
              placeholder={tr('请选择变量', 'Select variables')}
              mode="multiple"
              options={targetOptions(dataCols, kind, targets, reference)}
            />
          </Field>
          {kind === 'subVariables' ? (
            <Transformations />
          ) : kind === 'missing' ? (
            <Field label={tr('缺失编码', 'Missing codes')} name="missing">
              <Select
                mode="tags"
                className="w-full"
                placeholder={tr('输入编码后按回车，留空可清除', 'Press Enter after each code')}
              />
            </Field>
          ) : (
            <>
              <Field label={tr('插值方法', 'Imputation method')} name="method">
                <Select
                  className="w-full"
                  placeholder={tr('选择方法，留空可清除', 'Leave blank to clear')}
                  allowClear
                  options={Object.values(ALLOWED_INTERPOLATION_METHODS).map((method) => ({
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
                      ({ value }) => !targets.includes(value),
                    )}
                  />
                </Field>
              )}
            </>
          )}
          <div className="form-actions">
            <button
              type="submit"
              disabled={disabled || !targets.length}
              className="action-button primary"
            >
              <Check size={16} aria-hidden />
              {label}
            </button>
          </div>
        </Form>
      </FormPanel>
      <VariableGuide kind={kind} cols={dataCols} targets={targets} reference={reference}>
        {kind === 'missing' ? (
          <p>
            {tr(
              '每输入一个缺失编码按一次回车。留空可清除自定义编码和区间，空白单元格仍按缺失处理。',
              'Press Enter after each missing code. Leave blank to clear custom codes and ranges. Blank cells remain missing.',
            )}
          </p>
        ) : kind === 'interpolation' ? (
          <p>
            {tr(
              '插值使用筛选前整列的有效值，不按被试分组。最临近点和拉格朗日插值需指定数值参考列。留空可取消插值。',
              'Imputation uses the whole column before filtering, across participants. Nearest neighbor and Lagrange methods require a numeric reference. Leave blank to remove imputation.',
            )}
          </p>
        ) : (
          <>
            <p>
              {tr(
                '中心化减去均值，标准化再除以样本标准差。离散化可按等宽、等频或聚类分组。',
                'Centering subtracts the mean. Standardization also divides by the sample SD. Binning uses equal widths, equal frequencies or k-means.',
              )}
            </p>
            <p>
              {tr(
                '重新离散化会替换已有的离散列。留空可清除这三种转换，虚拟编码不受影响。',
                'Binning again replaces the grouped column. Leave blank to clear all three transformations. Dummy coding is unaffected.',
              )}
            </p>
          </>
        )}
      </VariableGuide>
      {dialog}
    </div>
  )
}

export function MissingValue() {
  return <ColumnSettings kind="missing" />
}
export function Interpolate() {
  return <ColumnSettings kind="interpolation" />
}
export function SubVariables() {
  return <ColumnSettings kind="subVariables" />
}
