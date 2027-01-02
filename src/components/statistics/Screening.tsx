import { X } from 'lucide-react'

import { useText } from '../../hooks/useLanguage'
import { runScreening } from '../../lib/calculates/runScreening'
import { Field, FieldList, useWatch } from '../controls/Form'
import { Checkbox, Input, NumberInput } from '../controls/Inputs'
import { FieldAction } from '../widgets/FieldAction'
import { AnalysisForm, VariableField } from './AnalysisForm'

function TimeLimits() {
  const tr = useText()
  const duration = useWatch<string>('duration')
  if (!duration) return null
  return (
    <div className="bootstrap-fields">
      <Field name="minTime" label={tr('最短时长', 'Minimum time')}>
        <NumberInput min={0} placeholder="0" />
      </Field>
      <Field name="maxTime" label={tr('最长时长', 'Maximum time')}>
        <NumberInput min={0} placeholder={tr('不限', 'No limit')} />
      </Field>
    </div>
  )
}

function Checks() {
  const tr = useText()
  return (
    <FieldList name="attention">
      {(fields, { add, remove }) => (
        <div className="mb-4 flex flex-col items-start gap-2">
          {fields.map(({ name, key }, i) => (
            <div key={key} className="w-full border border-[var(--rule)] px-3 pt-2">
              <div className="mb-1 flex items-center justify-between">
                <strong className="text-sm">
                  {tr('注意力检测题 {0}', 'Attention check {0}', i + 1)}
                </strong>
                <FieldAction
                  icon={<X size={15} />}
                  aria-label={tr('移除注意力检测题 {0}', 'Remove attention check {0}', i + 1)}
                  onClick={() => remove(i)}
                />
              </div>
              <VariableField name={[name, 'variable']} kind="all" label={tr('题目', 'Item')} />
              <Field
                name={[name, 'expected']}
                label={tr('指定答案', 'Expected answer')}
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: tr('请填写指定答案', 'Enter the expected answer'),
                  },
                ]}
              >
                <Input placeholder={tr('填写原始值', 'Enter the raw value')} />
              </Field>
            </div>
          ))}
          <FieldAction add onClick={() => add({})}>
            {tr('添加注意力检测题', 'Add attention check')}
          </FieldAction>
        </div>
      )}
    </FieldList>
  )
}

export function Screening() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={runScreening}
      defaults={{ missingPercent: 100, duplicates: true }}
      note={tr(
        '按当前筛选和插值结果核查。要查看原始作答，请先清除插值。',
        'Checks use filtered data with any imputed values. Clear imputation to review original answers.',
      )}
    >
      <VariableField
        name="variables"
        label={tr('原始题目（按问卷顺序）', 'Original items in questionnaire order')}
        multiple
      />
      <Field name="minRun" label={tr('连续相同作答 ≥', 'Consecutive identical answers ≥')}>
        <NumberInput integer min={2} placeholder={tr('全部题目', 'All items')} />
      </Field>
      <Field name="maxSD" label={tr('个体内标准差 ≤', 'Within-person SD ≤')}>
        <NumberInput min={0} placeholder={tr('不按标准差标记', 'No SD cutoff')} />
      </Field>
      <Field
        name="missingPercent"
        label={tr('缺失率（%）≥', 'Missing (%) ≥')}
        rules={[
          { required: true, message: tr('请填写缺失率阈值', 'Enter the missingness cutoff') },
        ]}
      >
        <NumberInput min={0} max={100} />
      </Field>
      <Field name="duplicates">
        <Checkbox>
          {tr('标记作答完整且逐题相同的记录', 'Flag identical complete response patterns')}
        </Checkbox>
      </Field>
      <VariableField name="duration" label={tr('作答时长', 'Response time')} optional />
      <TimeLimits />
      <Checks />
    </AnalysisForm>
  )
}
