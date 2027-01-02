import { X } from 'lucide-react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import type { CorrelationTableValues } from '../../lib/calculates/correlationTableOptions'
import { correlationTableReport } from '../../lib/calculates/runCorrelation'
import { Field, FieldList, useWatch, useFormStore } from '../controls/Form'
import { Checkbox, NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { FieldAction } from '../widgets/FieldAction'
import { VariableSelect } from '../widgets/VariableSelect'
import { AnalysisForm, Choice } from './AnalysisForm'

function reliabilityFor(variable: string) {
  const { dataCols, study } = useData.getState()
  const scale = dataCols.find((c) => c.name === variable)?.scored?.scale
  if (!scale) return { variable }
  const step = study?.recipe.steps.findLast((s) => s.kind === 'score' && s.rule.name === scale)
  if (step?.kind !== 'score') return { variable }
  const part =
    variable === scale ? step.rule : step.rule.dimensions?.find((d) => d.name === variable)
  if (!part || part.items.length < 2) return { variable }
  const keyed = new Map(
    dataCols
      .filter((c) => c.scored?.scale === scale && c.type === '等距或等比数据')
      .map((c) => [c.scored?.original, c.name]),
  )
  const items = part.items.flatMap((item) => keyed.get(item) ?? [])
  return items.length === part.items.length ? { variable, items } : { variable }
}

function Reliability() {
  const tr = useText()
  const variables = useWatch<string[]>('variables') ?? []
  const assigned = useWatch<CorrelationTableValues['reliability']>('reliability') ?? []
  const diagonal = useWatch<string>('diagonal')
  const form = useFormStore()
  if (diagonal !== 'reliability') return null
  const unused = variables.filter((v) => !assigned.some((x) => x.variable === v))
  return (
    <FieldList name="reliability">
      {(fields, { add, remove }) => (
        <div className="mb-5 flex flex-col gap-2">
          {fields.map(({ name, key }) => {
            const entry = assigned[name]
            return (
              <div key={key} className="border border-[var(--rule)] bg-[var(--surface)] px-3 py-2">
                <div className="field-row mb-2">
                  <Field
                    compact
                    name={[name, 'variable']}
                    rules={[
                      {
                        required: true,
                        check: () =>
                          variables.includes(entry.variable)
                            ? undefined
                            : tr('请重新选择表中变量', 'Choose a variable in the table.'),
                      },
                    ]}
                  >
                    <Select
                      aria-label={tr('信度对应的变量', 'Variable for reliability')}
                      options={variables.map((v) => ({
                        value: v,
                        label: v,
                        disabled: v !== entry.variable && !unused.includes(v),
                      }))}
                      onChange={(variable) => {
                        if (variable !== entry.variable)
                          form.setFieldValue(['reliability', name], reliabilityFor(variable))
                      }}
                    />
                  </Field>
                  <FieldAction
                    aria-label={tr('移除 {0} 的信度', 'Remove reliability for {0}', entry.variable)}
                    icon={<X size={15} />}
                    onClick={() => remove(name)}
                  />
                </div>
                <Field
                  name={[name, 'items']}
                  className="mb-2!"
                  rules={[
                    {
                      type: 'array',
                      min: 2,
                      message: tr('至少选择两道同向题目', 'Select at least two keyed items.'),
                    },
                  ]}
                >
                  <VariableSelect
                    aria-label={tr('{0} 的同向题目', 'Keyed items for {0}', entry.variable)}
                    placeholder={tr('选择同向题目计算 α', 'Keyed items for α')}
                    kind="numeric"
                    mode="multiple"
                    disabled={entry.coefficient !== undefined}
                    allowClear
                  />
                </Field>
                <Field name={[name, 'coefficient']} className="mb-0!">
                  <NumberInput
                    className="w-full!"
                    aria-label={tr('{0} 的已知信度', 'Known reliability for {0}', entry.variable)}
                    placeholder={tr('或填入已知信度', 'Or enter a known coefficient')}
                    max={1}
                    disabled={!!entry.items?.length}
                  />
                </Field>
              </div>
            )
          })}
          <FieldAction add disabled={!unused.length} onClick={() => add(reliabilityFor(unused[0]))}>
            {tr('添加信度', 'Add reliability')}
          </FieldAction>
        </div>
      )}
    </FieldList>
  )
}

export function CorrelationTable() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={correlationTableReport}
      defaults={{ method: 'pearson', missing: 'listwise', diagonal: 'one', stars: true }}
    >
      <Field
        name="variables"
        label={tr('变量（按表中顺序）', 'Variables in table order')}
        rules={[
          {
            required: true,
            type: 'array',
            min: 2,
            message: tr('至少选择两个变量', 'Select at least two variables.'),
          },
        ]}
      >
        <VariableSelect
          kind="numeric"
          mode="multiple"
          allowClear
          placeholder={tr('请选择变量', 'Select variables')}
        />
      </Field>
      <Choice
        name="method"
        label={tr('相关系数', 'Correlation')}
        options={{ pearson: 'Pearson r', spearman: 'Spearman ρ' }}
      />
      <Choice
        name="missing"
        label={tr('缺失值处理', 'Missing data')}
        options={{
          listwise: tr('整行删除', 'Listwise deletion'),
          pairwise: tr('成对删除', 'Pairwise deletion'),
        }}
      />
      <Choice
        name="diagonal"
        label={tr('对角线', 'Diagonal')}
        options={{
          one: '1',
          blank: tr('留空', 'Blank'),
          reliability: tr('信度系数', 'Reliability'),
        }}
      />
      <Reliability />
      <Field name="stars">
        <Checkbox>{tr('标记显著性', 'Show significance stars')}</Checkbox>
      </Field>
    </AnalysisForm>
  )
}
