import { X } from 'lucide-react'
import { useState } from 'react'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  descriptionKeys,
  metricLabels,
  type DescriptionOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { descriptionAnalysis } from '../../lib/calculates/analysisReports'
import { Form, Field, FieldList, useWatch } from '../controls/Form'
import { RadioGroup, NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { FieldAction } from '../widgets/FieldAction'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { SignificanceInput } from '../widgets/TestInputs'
import { VariableSelect } from '../widgets/VariableSelect'

function Levels({ name }: { name: 'percentiles' | 'scores' }) {
  const tr = useText()
  const percent = name === 'percentiles'
  const label = percent
    ? tr('百分位（0–100）', 'Percentile levels (0–100)')
    : tr('计算百分等级的原始分数', 'Scores for percentile ranks')
  return (
    <Field label={label}>
      <FieldList name={name}>
        {(fields, { add, remove }) => (
          <div className="flex flex-col gap-2">
            {fields.map(({ key, name: index }) => (
              <div className="flex gap-1" key={key}>
                <Field name={[index]} rules={[{ required: true }]} className="mb-0! min-w-0 flex-1">
                  <NumberInput
                    className="w-full!"
                    aria-label={label + ' ' + (index + 1)}
                    min={percent ? 0 : undefined}
                    max={percent ? 100 : undefined}
                  />
                </Field>
                <FieldAction
                  icon={<X size={15} />}
                  aria-label={tr('删除第 {0} 项', 'Remove item {0}', index + 1)}
                  onClick={() => remove(index)}
                  disabled={fields.length === 1}
                />
              </div>
            ))}
            <FieldAction add onClick={() => add(undefined)}>
              {percent ? tr('添加百分位', 'Add percentile') : tr('添加分数', 'Add score')}
            </FieldAction>
          </div>
        )}
      </FieldList>
    </Field>
  )
}

function DescriptiveInputs() {
  const tr = useText()
  const stats = useWatch<Option['statistic']>('statistic')
  return (
    <>
      {stats?.includes('ci') && (
        <Field
          label={tr('均值置信区间的显著性水平 α', 'Significance level α for the mean interval')}
        >
          <SignificanceInput />
        </Field>
      )}
      {stats?.includes('percentiles') && <Levels name="percentiles" />}
      {stats?.includes('percentileRanks') && <Levels name="scores" />}
    </>
  )
}

export function Description() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(descriptionAnalysis)
  const [formType, setFormType] = useState<Option['type']>(initialValues?.type ?? 'peer')
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          onFinish={onFinish}
          initialValues={{
            type: 'peer',
            alpha: 0.05,
            percentiles: [10, 90],
            scores: [0],
            ...initialValues,
          }}
          disabled={disabled}
        >
          <Field
            name="type"
            label={tr('待描述统计的变量类型', 'Summarize')}
            rules={[
              { required: true, message: tr('请选择待描述统计的变量类型', 'Choose a data layout') },
            ]}
          >
            <RadioGroup
              onChange={setFormType}
              options={[
                { value: 'peer', label: tr('被试内变量', 'By variable') },
                { value: 'independent', label: tr('被试间变量', 'By group') },
              ]}
            />
          </Field>
          {formType === 'peer' ? (
            <Field
              label={tr('选择变量（可多选）', 'Variables')}
              name="variables"
              rules={[{ required: true, message: tr('请选择变量', 'Select variables') }]}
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
                label={tr('选择数据变量', 'Data variable')}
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
                  { required: true, message: tr('请选择分组变量', 'Select a grouping variable') },
                ]}
              >
                <VariableSelect
                  placeholder={tr('请选择分组变量', 'Select a grouping variable')}
                  kind="group"
                />
              </Field>
            </>
          )}
          <Field
            label={tr('描述统计量（可多选）', 'Statistics')}
            name="statistic"
            rules={[{ required: true, message: tr('请选择描述统计量', 'Select statistics') }]}
          >
            <Select
              className="w-full"
              placeholder={tr('请选择描述统计量', 'Select statistics')}
              mode="multiple"
              options={descriptionKeys.map((value) => ({ value, label: metricLabels(tr)[value] }))}
            />
          </Field>
          <DescriptiveInputs />
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
