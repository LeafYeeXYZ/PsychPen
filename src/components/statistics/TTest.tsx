import { useAnalysis } from '../../hooks/useAnalysis'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { twoGroups } from '../../lib/calculates/groups'
import type { PermutationSettings } from '../../lib/calculates/runPermutation'
import { tTestAnalysis, type TOptions } from '../../lib/calculates/tTest'
import { Form, Field, useWatch } from '../controls/Form'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { TestInputs } from '../widgets/TestInputs'
import { VariableSelect } from '../widgets/VariableSelect'
import { PermutationFields, permutationInitial } from './PermutationFields'

type Kind = 'one' | 'paired' | 'independent' | 'welch'
type Values = TOptions &
  PermutationSettings & {
    variable: string
    variable1: string
    variable2: string
    dataVar: string
    groupVar: string
  }

function GroupOrder() {
  const tr = useText()

  const rows = useData((s) => s.dataRows)
  const dataVar: unknown = useWatch('dataVar')
  const groupVar: unknown = useWatch('groupVar')
  if (typeof dataVar !== 'string' || typeof groupVar !== 'string') return null
  let hint: string
  try {
    const { group1label, group2label } = twoGroups(rows, dataVar, groupVar)
    hint = tr(
      '均值差按“{0}”减“{1}”计算',
      'Mean difference = “{0}” − “{1}”',
      group1label,
      group2label,
    )
  } catch (error) {
    hint = error instanceof Error ? error.message : tr('无法分组', 'No valid groups')
  }
  return (
    <p className="mb-4 text-sm break-all text-[var(--muted)]" role="status">
      {hint}
    </p>
  )
}

export function TTest({ kind }: { kind: Kind }) {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Values>(
    (rows, values, signal) => tTestAnalysis(rows, { ...values, kind }, signal),
  )
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Values>
          onFinish={onFinish}
          initialValues={{ expect: 0, alpha: 0.05, ...permutationInitial(), ...initialValues }}
          disabled={disabled}
        >
          {kind === 'one' ? (
            <Field
              label={tr('选择变量', 'Select a variable')}
              name="variable"
              rules={[{ required: true, message: tr('请选择变量', 'Select variables') }]}
            >
              <VariableSelect placeholder={tr('请选择变量', 'Select variables')} kind="numeric" />
            </Field>
          ) : kind === 'paired' ? (
            <>
              <Field
                label={tr('配对变量 A', 'Paired variable A')}
                name="variable1"
                rules={[
                  { required: true, message: tr('请选择配对变量 A', 'Select paired variable A') },
                ]}
              >
                <VariableSelect
                  placeholder={tr('请选择配对变量', 'Select paired variables')}
                  kind="numeric"
                />
              </Field>
              <Field
                label={tr('配对变量 B（检验 A − B）', 'Paired variable B (test A − B)')}
                name="variable2"
                rules={[
                  { required: true, message: tr('请选择配对变量 B', 'Select paired variable B') },
                ]}
              >
                <VariableSelect
                  placeholder={tr('请选择配对变量', 'Select paired variables')}
                  kind="numeric"
                />
              </Field>
            </>
          ) : (
            <>
              <Field
                label={tr('选择数据变量', 'Data variable')}
                name="dataVar"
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
                label={tr('选择分组变量', 'Select a grouping variable')}
                name="groupVar"
                rules={[
                  { required: true, message: tr('请选择分组变量', 'Select a grouping variable') },
                ]}
              >
                <VariableSelect
                  placeholder={tr('请选择分组变量', 'Select a grouping variable')}
                  kind="group"
                />
              </Field>
              <GroupOrder />
            </>
          )}
          {(kind === 'independent' || kind === 'paired') && <PermutationFields />}
          <TestInputs />
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>
      <Report />
    </div>
  )
}
