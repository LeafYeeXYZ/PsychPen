import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { proportionGroups, proportionReport } from '../../lib/calculates/proportionReport'
import { Field, useWatch } from '../controls/Form'
import { Checkbox } from '../controls/Inputs'
import { TestDirection } from '../widgets/TestInputs'
import { AnalysisForm, VariableField } from './AnalysisForm'
import { Counts, TargetEvent } from './GroupAnalyses'

function GroupOrder() {
  const tr = useText()
  const variable = useWatch<string>('variable')
  const group = useWatch<string>('group')
  const count = useWatch<string>('count')
  const rows = useData((s) => s.dataRows)
  if (!variable || !group) return null
  let hint: string
  try {
    const {
      labels: [a, b],
    } = proportionGroups(rows, { variable, group, count })
    hint = tr('比例差按“{0}”减“{1}”计算', 'Difference in proportions = “{0}” − “{1}”', a, b)
  } catch (error) {
    hint = error instanceof Error ? error.message : tr('无法分组', 'No valid groups')
  }
  return (
    <p role="status" className="field-note">
      {hint}
    </p>
  )
}

export function Proportions() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={proportionReport}
      defaults={{ alternative: 'two.sided', alpha: 0.05, correct: true }}
    >
      <VariableField name="variable" kind="group" label={tr('二分类变量', 'Binary variable')} />
      <TargetEvent />
      <VariableField
        name="group"
        kind="group"
        label={tr('分组变量（两组）', 'Grouping variable (two groups)')}
      />
      <Counts />
      <GroupOrder />
      <TestDirection />
      <Field name="correct">
        <Checkbox>{tr('Yates 连续性校正', 'Yates’ continuity correction')}</Checkbox>
      </Field>
    </AnalysisForm>
  )
}
