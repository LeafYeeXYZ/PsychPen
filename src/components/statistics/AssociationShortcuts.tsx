import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import {
  kendallWReport,
  phiReport,
  pointBiserialReport,
} from '../../lib/calculates/associationShortcuts'
import { completeRows, encodeGroups } from '../../lib/calculates/groups'
import { Field, useWatch } from '../controls/Form'
import { SignificanceInput } from '../widgets/TestInputs'
import { AnalysisForm, VariableField } from './AnalysisForm'

function Coding({ paired = false }: { paired?: boolean }) {
  const rows = useData((s) => s.dataRows)
  const a = useWatch<string>(paired ? 'row' : 'value')
  const b = useWatch<string>(paired ? 'column' : 'group')
  if (!a || !b) return null
  const names = paired ? [a, b] : [b]
  let hint: string
  try {
    const valid = completeRows(rows, paired ? [] : [a], names)
    hint = names
      .map((name) => {
        const [zero, one] = encodeGroups(valid, name, 2).labels
        return name + ' (0 = ' + zero + ', 1 = ' + one + ')'
      })
      .join(' · ')
  } catch (error) {
    if (!(error instanceof Error)) return null
    hint = error.message
  }
  return (
    <p className="field-note" role="status">
      {hint}
    </p>
  )
}

export function PointBiserial() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={pointBiserialReport}
      defaults={{ alpha: 0.05 }}
      note={tr(
        '正相关表示编码为 1 的组均值更高。',
        'A positive correlation means the group coded 1 has the higher mean.',
      )}
    >
      <VariableField name="value" label={tr('连续变量', 'Continuous variable')} />
      <VariableField name="group" label={tr('二分类变量', 'Binary variable')} kind="group" />
      <Coding />
      <Field label={tr('显著性水平（α）', 'Significance level (α)')}>
        <SignificanceInput />
      </Field>
    </AnalysisForm>
  )
}

export function Phi() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={phiReport}
      note={tr(
        '每行一对观测。反转任一变量的编码会改变 φ 的符号。',
        'Use one pair per row. Reversing the coding of either variable changes the sign of φ.',
      )}
    >
      <VariableField
        name="row"
        label={tr('行变量（二分类）', 'Row variable (binary)')}
        kind="group"
      />
      <VariableField
        name="column"
        label={tr('列变量（二分类）', 'Column variable (binary)')}
        kind="group"
      />
      <Coding paired />
    </AnalysisForm>
  )
}

export function KendallW() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={kendallWReport}
      note={tr(
        '每行一个对象，每列一名评分者。各列评分方向须一致。W 衡量多名评分者的排序一致性，τ-b 衡量两个变量的等级相关。',
        'Use one row per target and one column per rater, all scored in the same direction. W measures agreement among raters. τ-b measures rank correlation between two variables.',
      )}
    >
      <VariableField
        name="variables"
        label={tr('评分者（至少两列）', 'Raters (at least two)')}
        multiple
      />
    </AnalysisForm>
  )
}
