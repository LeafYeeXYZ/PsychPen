import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import {
  independentSamples,
  independentZReport,
  oneSampleZReport,
  varianceRatioReport,
  varianceReport,
} from '../../lib/calculates/parametricReports'
import { Field, useWatch } from '../controls/Form'
import { NumberInput } from '../controls/Inputs'
import { TestDirection } from '../widgets/TestInputs'
import { AnalysisForm, VariableField } from './AnalysisForm'

const defaults = { alternative: 'two.sided', alpha: 0.05 } as const

function Parameter({
  name = 'expect',
  label,
  positive = false,
}: {
  name?: string
  label: string
  positive?: boolean
}) {
  const tr = useText()
  return (
    <Field
      label={label}
      name={name}
      rules={[
        { required: true, message: tr('请输入{0}', 'Enter {0}', label) },
        {
          check: (v) =>
            positive && !(typeof v === 'number' && v > 0)
              ? tr('请输入大于 0 的值', 'Enter a positive value')
              : undefined,
        },
      ]}
    >
      <NumberInput className="w-full!" min={positive ? 0 : undefined} />
    </Field>
  )
}

function IndependentFields({ ratio = false }: { ratio?: boolean }) {
  const tr = useText()
  const rows = useData((s) => s.dataRows)
  const value = useWatch<string>('value')
  const group = useWatch<string>('group')
  let labels: string[] = []
  let hint: string | undefined
  if (value && group) {
    try {
      labels = independentSamples(rows, value, group).groups
      hint = ratio
        ? tr(
            '方差比为“{0}”的方差除以“{1}”的方差',
            'Variance ratio = variance of “{0}” / variance of “{1}”',
            labels[0],
            labels[1],
          )
        : tr('均值差按“{0}”减“{1}”计算', 'Mean difference = “{0}” − “{1}”', labels[0], labels[1])
    } catch (error) {
      hint = error instanceof Error ? error.message : tr('无法分组', 'No valid groups')
    }
  }
  return (
    <>
      <VariableField name="value" label={tr('数据变量', 'Data variable')} />
      <VariableField name="group" label={tr('分组变量', 'Grouping variable')} kind="group" />
      {hint && (
        <p className="field-note" role="status">
          {hint}
        </p>
      )}
      {!ratio && (
        <>
          <Parameter
            name="sigma1"
            positive
            label={tr(
              '{0}的已知总体标准差',
              'Known population SD for {0}',
              labels[0] ?? tr('第一组', 'group 1'),
            )}
          />
          <Parameter
            name="sigma2"
            positive
            label={tr(
              '{0}的已知总体标准差',
              'Known population SD for {0}',
              labels[1] ?? tr('第二组', 'group 2'),
            )}
          />
        </>
      )}
    </>
  )
}

export function OneSampleZ() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={oneSampleZReport}
      defaults={{ ...defaults, expect: 0 }}
      note={tr(
        '总体标准差未知时，可用单样本 t 检验。',
        'If the population SD is unknown, consider a one-sample t test.',
      )}
    >
      <VariableField name="variable" label={tr('数据变量', 'Data variable')} />
      <Parameter name="sigma" positive label={tr('已知总体标准差', 'Known population SD')} />
      <Parameter label={tr('假设均值', 'Hypothesized mean')} />
      <TestDirection />
    </AnalysisForm>
  )
}

export function IndependentZ() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={independentZReport}
      defaults={{ ...defaults, expect: 0 }}
      note={tr(
        '两组须相互独立。总体标准差未知时，可用 Welch t 检验。',
        'Use independent groups. If the population SDs are unknown, consider Welch’s t test.',
      )}
    >
      <IndependentFields />
      <Parameter label={tr('假设均值差', 'Hypothesized mean difference')} />
      <TestDirection />
    </AnalysisForm>
  )
}

export function VarianceTest() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={varianceReport}
      defaults={{ ...defaults, expect: 1 }}
      note={tr(
        '适用于来自正态总体的独立观测。检验值使用方差，即标准差的平方。',
        'Use independent observations from a normal population. Enter the variance, the square of the SD.',
      )}
    >
      <VariableField name="variable" label={tr('数据变量', 'Data variable')} />
      <Parameter positive label={tr('假设总体方差', 'Hypothesized population variance')} />
      <TestDirection />
    </AnalysisForm>
  )
}

export function VarianceRatio() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={varianceRatioReport}
      defaults={{ ...defaults, expect: 1 }}
      note={tr(
        '适用于两个正态总体的独立样本。检验方差是否相等时，假设方差比填 1。',
        'Use independent samples from two normal populations. Enter 1 to test for equal variances.',
      )}
    >
      <IndependentFields ratio />
      <Parameter positive label={tr('假设方差比', 'Hypothesized variance ratio')} />
      <TestDirection />
    </AnalysisForm>
  )
}
