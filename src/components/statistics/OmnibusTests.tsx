import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import {
  cochranReport,
  ksGroups,
  medianReport,
  twoSampleKSReport,
} from '../../lib/calculates/omnibusReports'
import { Field, useWatch } from '../controls/Form'
import { Select } from '../controls/Select'
import { AnalysisForm, Choice, VariableField } from './AnalysisForm'

function GroupFields() {
  const tr = useText()
  return (
    <>
      <VariableField name="value" label={tr('数据变量', 'Data variable')} />
      <VariableField name="group" label={tr('分组变量', 'Grouping variable')} kind="group" />
    </>
  )
}

export function MedianTest() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={medianReport}
      defaults={{ ties: 'below' }}
      note={tr(
        '用所有组的合并中位数划分高低，比较两个或更多独立组。',
        'Use the pooled median to compare counts in two or more independent groups.',
      )}
    >
      <GroupFields />
      <Choice
        name="ties"
        label={tr('等于中位数的观测', 'Ties at the median')}
        options={{
          below: tr('计入低分组', 'Count with lower values'),
          above: tr('计入高分组', 'Count with higher values'),
          omit: tr('排除', 'Exclude'),
        }}
      />
    </AnalysisForm>
  )
}

function RepeatedEvent() {
  const tr = useText()
  const variables = useWatch<string[]>('variables') ?? []
  const rows = useData((s) => s.dataRows)
  const levels = new Set<string>()
  if (variables.length) {
    for (const row of rows) {
      if (variables.some((key) => row[key] === undefined)) continue
      for (const key of variables) levels.add(String(row[key]))
      if (levels.size > 2) break
    }
  }
  return (
    <Field
      name="event"
      label={tr('目标事件', 'Target event')}
      rules={[{ required: true, message: tr('请选择目标事件', 'Choose the target event') }]}
    >
      <Select
        placeholder={tr('选择事件原值', 'Choose the raw event value')}
        options={levels.size > 2 ? [] : Array.from(levels, (value) => ({ value, label: value }))}
        emptyText={
          levels.size > 2
            ? tr('请核对二分类编码', 'Check binary coding')
            : tr('请先选择有完整记录的测量列', 'Select measurements with complete cases')
        }
      />
    </Field>
  )
}

export function CochranQ() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={cochranReport}
      note={tr(
        '每人一行，各列使用相同的二分类编码。仅纳入所有测量均完整的记录。',
        'Use one row per person and the same binary codes throughout. Only complete rows are included.',
      )}
    >
      <VariableField
        name="variables"
        multiple
        kind="group"
        label={tr('配对测量（至少三列）', 'Paired measurements (at least three)')}
      />
      <RepeatedEvent />
    </AnalysisForm>
  )
}

function GroupOrder() {
  const tr = useText()
  const value = useWatch<string>('value')
  const group = useWatch<string>('group')
  const rows = useData((s) => s.dataRows)
  if (!value || !group) return null
  let hint: string
  try {
    const { groups } = ksGroups(rows, value, group)
    hint = tr(
      'A 组为“{0}”，B 组为“{1}”。',
      'Group A is “{0}” and group B is “{1}”.',
      groups[0],
      groups[1],
    )
  } catch (error) {
    hint = error instanceof Error ? error.message : tr('请核对组别', 'Check the groups')
  }
  return (
    <p role="status" className="field-note">
      {hint}
    </p>
  )
}

export function TwoSampleKS() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={twoSampleKSReport}
      defaults={{ alternative: 'two.sided' }}
      note={tr(
        '累积概率是在同一阈值下，取值不超过该阈值的比例。',
        'Cumulative probability is the proportion at or below a given threshold.',
      )}
    >
      <GroupFields />
      <GroupOrder />
      <Choice
        name="alternative"
        label={tr('检验方向', 'Alternative')}
        options={{
          'two.sided': tr('双侧（分布不同）', 'Two-sided (different distributions)'),
          greater: tr('A 组累积概率更高（取值偏小）', 'Higher CDF in A (lower values)'),
          less: tr('A 组累积概率更低（取值偏大）', 'Lower CDF in A (higher values)'),
        }}
      />
    </AnalysisForm>
  )
}
