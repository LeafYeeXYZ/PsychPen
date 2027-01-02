import { X } from 'lucide-react'
import { useState } from 'react'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import {
  contrastKeys,
  contrastLabels,
  postHocKeys,
  postHocLabels,
  type OneWayAnovaOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { checkPairCount, splitGroups } from '../../lib/calculates/groups'
import { runOneWay } from '../../lib/calculates/runOneWay'
import { Form, Field, FieldList, useForm, useWatch } from '../controls/Form'
import { differentFrom } from '../controls/formStore'
import { NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { FieldAction } from '../widgets/FieldAction'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

function contrastDefaults({ value, group, contrast, levels }: Partial<Option>) {
  if (!contrast || !value || !group) return {}
  try {
    const labels = levels ?? splitGroups(useData.getState().dataRows, value, group).groups
    checkPairCount(labels.length)
    return { levels: labels, scores: labels.map((_, i) => i + 1) }
  } catch {
    // The report validates missing observations and the group limit on submission.
    return {}
  }
}

function GroupInputs({ levels, row }: { levels: string[]; row?: number }) {
  return (
    <div className="grid gap-2">
      {levels.map((group, i) => (
        <Field
          key={group}
          className="mb-0! grid grid-cols-[minmax(0,1fr)_40%] items-center gap-x-2 wrap-anywhere [&>.field-error]:col-span-2 [&>label]:mb-0!"
          name={[row ?? 'scores', i]}
          label={group}
          rules={[{ required: true }]}
        >
          <NumberInput className="w-full!" />
        </Field>
      ))}
    </div>
  )
}

function ContrastInputs() {
  const tr = useText()
  const type = useWatch<Option['contrast']>('contrast')
  const levels = useWatch<string[]>('levels')
  if (!type || !levels || levels.length < 2) return null
  if (type === 'dunnett')
    return (
      <Field name="control" label={tr('对照组', 'Control group')} rules={[{ required: true }]}>
        <Select options={levels.map((value) => ({ value, label: value }))} />
      </Field>
    )
  if (type === 'polynomial')
    return (
      <>
        <Field label={tr('水平分数（各组须不同）', 'Scores (distinct for each group)')}>
          <GroupInputs levels={levels} />
        </Field>
        <Field name="degree" label={tr('最高阶数', 'Maximum degree')}>
          <NumberInput
            className="w-full!"
            integer
            min={1}
            max={levels.length - 1}
            placeholder={String(levels.length - 1)}
          />
        </Field>
      </>
    )
  return (
    <Field
      label={tr('对比系数（每个对比的系数和为 0）', 'Coefficients (sum to zero in each contrast)')}
    >
      <FieldList name="coefficients">
        {(fields, { add, remove }) => (
          <div className="flex flex-col items-start gap-2">
            {fields.map(({ key, name }) => (
              <div key={key} className="w-full border border-[var(--rule)] px-3 py-2">
                <div className="mb-1 flex items-center justify-between">
                  <strong className="text-sm">{tr('对比 {0}', 'Contrast {0}', name + 1)}</strong>
                  {fields.length > 1 && (
                    <FieldAction
                      aria-label={tr('删除对比 {0}', 'Remove contrast {0}', name + 1)}
                      icon={<X size={15} />}
                      onClick={() => remove(name)}
                    />
                  )}
                </div>
                <GroupInputs levels={levels} row={name} />
              </div>
            ))}
            <FieldAction add onClick={() => add([])}>
              {tr('添加对比', 'Add contrast')}
            </FieldAction>
          </div>
        )}
      </FieldList>
    </Field>
  )
}

export function OneWayANOVA() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(runOneWay)
  const [defaults] = useState(() => contrastDefaults(initialValues))
  const form = useForm<Option>({ coefficients: [[]], ...defaults, ...initialValues })
  function updateGroups(changes: Partial<Option>) {
    if ('value' in changes || 'group' in changes)
      form.setFieldsValue({
        levels: undefined,
        scores: undefined,
        degree: undefined,
        coefficients: [[]],
        control: undefined,
      })
    const current = form.snapshot()
    if (current.contrast && !current.levels) form.setFieldsValue(contrastDefaults(current))
  }
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          onFinish={(values) =>
            onFinish(
              values.contrast && values.contrast !== 'dunnett'
                ? { ...values, levels: form.snapshot().levels }
                : values,
            )
          }
          form={form}
          onValuesChange={updateGroups}
          disabled={disabled}
        >
          <Field
            label={tr('因变量', 'Outcome')}
            name="value"
            rules={[
              { required: true, message: tr('请选择因变量', 'Choose an outcome') },
              differentFrom(
                ['group'],
                tr(
                  '因变量和分组变量相同，请另选一列',
                  'Choose different outcome and grouping variables',
                ),
              ),
            ]}
          >
            <VariableSelect placeholder={tr('请选择因变量', 'Choose an outcome')} kind="numeric" />
          </Field>
          <Field
            label={tr('分组变量', 'Grouping variable')}
            name="group"
            rules={[
              { required: true, message: tr('请选择分组变量', 'Select a grouping variable') },
              differentFrom(
                ['value'],
                tr(
                  '因变量和分组变量相同，请另选一列',
                  'Choose different outcome and grouping variables',
                ),
              ),
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择分组变量', 'Select a grouping variable')}
              kind="group"
            />
          </Field>
          <Field label={tr('组间对比', 'Contrasts')} name="contrast">
            <Select
              allowClear
              placeholder={tr('无', 'None')}
              options={contrastKeys.map((value) => ({ value, label: contrastLabels(tr)[value] }))}
            />
          </Field>
          <ContrastInputs />
          <Field label={tr('事后检验（可多选或留空）', 'Post hoc tests (optional)')} name="method">
            <Select
              className="w-full"
              placeholder={tr('请选择事后检验方法', 'Choose a post hoc test')}
              mode="multiple"
              options={postHocKeys.map((value) => ({ value, label: postHocLabels(tr)[value] }))}
            />
          </Field>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
