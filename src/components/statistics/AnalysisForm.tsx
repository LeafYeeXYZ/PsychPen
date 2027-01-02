import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { use, type ReactNode, type ComponentType } from 'react'

import { useAnalysis, type Calculate } from '../../hooks/useAnalysis'
import { invalidateCalculation } from '../../hooks/useAnalysisState'
import { useText } from '../../hooks/useLanguage'
import { WorkspaceNav } from '../../hooks/useNav'
import { adjustmentLabels } from '../../lib/calculates/analysisOptions'
import { Form, Field, FieldList, useForm, useWatch } from '../controls/Form'
import type { FormStore } from '../controls/formStore'
import { Input, NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { FieldAction } from '../widgets/FieldAction'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function AnalysisForm<T extends object>({
  calculate,
  defaults,
  children,
  chartControls: ChartControls,
  note,
}: {
  calculate: Calculate<T>
  defaults?: Partial<T>
  children: ReactNode
  chartControls?: ComponentType<{ form: FormStore<T>; submit: (values: T) => void }>
  note?: string
}) {
  const { disabled, initialValues, onFinish, cancel } = useAnalysis<T>(calculate)
  const form = useForm<T>({ ...defaults, ...initialValues })
  const nav = use(WorkspaceNav)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<T>
          disabled={disabled}
          form={form}
          onValuesChange={
            nav.activeMainPage === '工具'
              ? () => invalidateCalculation(nav.activeToolsViewSubPage)
              : undefined
          }
          onFinish={onFinish}
        >
          {children}
          {note && <p className="field-note">{note}</p>}
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>
      <Report chartControls={ChartControls && <ChartControls form={form} submit={onFinish} />} />
    </div>
  )
}

export function VariableField({
  name,
  label,
  kind = 'numeric',
  multiple,
  optional,
  placeholder,
  limit,
}: {
  name: string | (string | number)[]
  label: string
  kind?: 'numeric' | 'group' | 'all'
  multiple?: boolean
  optional?: boolean
  placeholder?: string
  limit?: number
}) {
  const tr = useText()

  return (
    <Field
      name={name}
      label={label}
      rules={optional ? [] : [{ required: true, message: tr('请选择{0}', 'Choose {0}', label) }]}
    >
      <VariableSelect
        kind={kind}
        allowClear
        mode={multiple ? 'multiple' : undefined}
        maxCount={limit}
        placeholder={placeholder ?? (optional ? tr('可选', 'Optional') : tr('请选择', 'Select'))}
      />
    </Field>
  )
}

export function Choice({
  name,
  label,
  options,
}: {
  name: string
  label: string
  options: Record<string, string>
}) {
  const tr = useText()

  return (
    <Field
      name={name}
      label={label}
      rules={[{ required: true, message: tr('请选择{0}', 'Choose {0}', label) }]}
    >
      <Select options={Object.entries(options).map(([value, text]) => ({ value, label: text }))} />
    </Field>
  )
}

export function Correction() {
  const tr = useText()

  return (
    <Choice
      name="correction"
      label={tr('多重比较校正', 'Multiple comparisons')}
      options={adjustmentLabels}
    />
  )
}
export function IntegerField({
  name,
  label,
  min,
  max,
  step = 1,
}: {
  name: string
  label: string
  min: number
  max: number
  step?: number
}) {
  const tr = useText()

  return (
    <Field
      name={name}
      label={label}
      rules={[
        {
          required: true,
          type: 'integer',
          min,
          max,
          message: tr('请输入 {0} 至 {1} 的整数', 'Enter an integer from {0} to {1}', min, max),
        },
      ]}
    >
      <NumberInput className="w-full!" min={min} max={max} step={step} integer />
    </Field>
  )
}
export function Seed() {
  const tr = useText()

  return <IntegerField name="seed" label={tr('随机种子', 'Random seed')} min={0} max={2147483647} />
}

export function BlockList({
  factors = false,
  optional = false,
}: {
  factors?: boolean | 'methods'
  optional?: boolean
}) {
  const tr = useText()

  const methods = factors === 'methods'
  const noun = methods
    ? tr('方法因子', 'Method factor')
    : factors
      ? tr('因子', 'Factor')
      : tr('区块', 'Block')
  const list = methods ? 'methods' : factors ? 'factors' : 'blocks'
  const rows = useWatch<{ name?: string }[]>(list) ?? []
  function newFactor() {
    const names = new Set(rows.map((f) => f.name?.trim()))
    let i = 1
    const prefix = methods ? 'M' : 'F'
    while (names.has(prefix + i)) i++
    return { name: prefix + i, items: [] }
  }
  return (
    <FieldList name={list}>
      {(fields, { add, remove, move }) => (
        <div className="mb-5 flex flex-col gap-2">
          {fields.map(({ name, key }, i) => (
            <div key={key} className="border border-[var(--rule)] bg-[var(--surface)] px-3 py-2">
              <div className="mb-1 flex items-center gap-1">
                <strong className="mr-auto text-sm">
                  {noun} {i + 1}
                </strong>
                {i > 0 && (
                  <FieldAction
                    aria-label={tr('上移{0} {1}', 'Move {0} {1} up', noun, i + 1)}
                    icon={<ArrowUp size={15} />}
                    onClick={() => move(i, i - 1)}
                  />
                )}
                {i < fields.length - 1 && (
                  <FieldAction
                    aria-label={tr('下移{0} {1}', 'Move {0} {1} down', noun, i + 1)}
                    icon={<ArrowDown size={15} />}
                    onClick={() => move(i, i + 1)}
                  />
                )}
                {(optional || fields.length > 1) && (
                  <FieldAction
                    aria-label={tr('删除{0} {1}', 'Remove {0} {1}', noun, i + 1)}
                    icon={<X size={15} />}
                    onClick={() => remove(i)}
                  />
                )}
              </div>
              {factors && (
                <Field
                  className="mb-2!"
                  name={[name, 'name']}
                  rules={[
                    {
                      required: true,
                      whitespace: true,
                      message: tr('请填写因子名称', 'Enter a factor name'),
                    },
                  ]}
                >
                  <Input
                    placeholder={tr('因子名称', 'Factor name')}
                    aria-label={
                      methods
                        ? tr('方法因子 {0} 的名称', 'Name of method factor {0}', i + 1)
                        : tr('因子 {0} 的名称', 'Name of factor {0}', i + 1)
                    }
                  />
                </Field>
              )}
              <Field
                name={factors ? [name, 'items'] : name}
                className="mb-1!"
                rules={[
                  {
                    required: true,
                    type: 'array',
                    min: 1,
                    message: tr('请为该{0}选择变量', 'Choose variables for this {0}', noun),
                  },
                ]}
              >
                <VariableSelect
                  kind="numeric"
                  mode="multiple"
                  allowClear
                  aria-label={tr('{0} {1} 的变量', 'Variables for {0} {1}', noun, i + 1)}
                  placeholder={
                    factors
                      ? tr('选择所属题目', 'Choose items for this factor')
                      : tr('选择本步加入的变量', 'Add predictors for this step')
                  }
                />
              </Field>
            </div>
          ))}
          <FieldAction add onClick={() => add(factors ? newFactor() : [])}>
            {methods
              ? tr('添加方法因子', 'Add method factor')
              : factors
                ? optional
                  ? tr('添加潜变量', 'Add latent variable')
                  : tr('添加因子', 'Add factor')
                : tr('添加区块', 'Add block')}
          </FieldAction>
        </div>
      )}
    </FieldList>
  )
}

export function BootstrapFields() {
  const tr = useText()
  return (
    <div className="bootstrap-fields">
      <IntegerField
        name="B"
        label={tr('Bootstrap 抽样次数', 'Bootstrap samples')}
        min={100}
        max={100000}
        step={100}
      />
      <Seed />
    </div>
  )
}
