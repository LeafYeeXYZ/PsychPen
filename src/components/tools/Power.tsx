import { ChartSpline } from 'lucide-react'
import { power } from 'psychpen/power'

import { useAnalysisState } from '../../hooks/useAnalysisState'
import { useText } from '../../hooks/useLanguage'
import { useNav } from '../../hooks/useNav'
import { showHypothesis } from '../../lib/calculates/hypothesis'
import {
  powerReport,
  powerModes,
  powerKinds,
  effectNames,
  type PowerOptions,
} from '../../lib/calculates/power'
import { Field, useFormDisabled, useFormStore, useWatch } from '../controls/Form'
import { NumberInput } from '../controls/Inputs'
import { notify } from '../controls/notify'
import { AnalysisForm, Choice, IntegerField } from '../statistics/AnalysisForm'

function Decimal({
  name,
  label,
  min = 0,
  max,
  step = 0.01,
}: {
  name: string
  label: string
  min?: number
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
          type: 'number',
          min,
          max,
          message: tr('请输入 {0} 至 {1} 的数值', 'Enter a number from {0} to {1}.', min, max),
        },
        {
          check: (value, read) => {
            const alpha = read('alpha')
            if (
              name === 'target' &&
              typeof alpha === 'number' &&
              typeof value === 'number' &&
              value <= alpha
            )
              return tr('目标检验力须大于 α', 'Target power must exceed α.')
          },
        },
      ]}
      clearOnUnmount
    >
      <NumberInput className="w-full!" min={min} max={max} step={step} />
    </Field>
  )
}

function Preview() {
  const tr = useText()
  const store = useFormStore()
  const disabled = useFormDisabled()
  async function open() {
    const values: Partial<PowerOptions> | undefined = store.validate()
    if (!values) {
      queueMicrotask(() =>
        document.querySelector<HTMLElement>('.workspace-form [aria-invalid="true"]')?.focus(),
      )
      return
    }
    const { kind, mode, alpha, alternative = 'two' } = values
    if (
      !(kind === 'independent' || kind === 'one' || kind === 'paired') ||
      !mode ||
      alpha === undefined
    )
      return
    const before = store.snapshot()
    const nav = useNav.getState()
    try {
      const { n, effect } = await power({ ...values, kind, mode, alpha })
      if (store.snapshot() === before && useNav.getState() === nav)
        showHypothesis({ kind, number: n, effect, alpha, alternative })
    } catch (error) {
      if (error instanceof Error) notify.error(error.message)
    }
  }
  return (
    <button
      type="button"
      className="action-button mb-3"
      disabled={disabled}
      onClick={() => void open()}
    >
      <ChartSpline size={16} aria-hidden />
      {tr('演示当前设计', 'Simulate this design')}
    </button>
  )
}
function Fields() {
  const tr = useText()

  const kind = useWatch<PowerOptions['kind']>('kind') ?? 'independent'
  const mode = useWatch<PowerOptions['mode']>('mode') ?? 'size'
  return (
    <>
      {kind !== 'regression' && kind !== 'anova' && (
        <Choice
          name="alternative"
          label={tr('检验方向', 'Alternative')}
          options={{
            two: tr('双尾', 'Two-tailed'),
            one: tr('单尾（按事前方向）', 'One-tailed (prespecified direction)'),
          }}
        />
      )}
      {kind === 'anova' && (
        <IntegerField name="groups" label={tr('组数', 'Groups')} min={2} max={100} />
      )}
      {kind === 'regression' && (
        <>
          <IntegerField
            name="predictors"
            label={tr(
              '完整模型预测变量数（不含截距）',
              'Predictors in the full model (excluding the intercept)',
            )}
            min={1}
            max={500}
          />
          <IntegerField
            name="tested"
            label={tr('新增预测变量数', 'Additional predictors')}
            min={1}
            max={500}
          />
        </>
      )}
      <Decimal
        name="alpha"
        label={tr('显著性水平 α', 'Significance level α')}
        min={0.000001}
        max={0.999999}
      />
      {mode !== 'sensitivity' && (
        <Decimal
          name="effect"
          label={tr('效应量 · {0}', 'Effect size · {0}', effectNames(tr)[kind])}
          max={kind === 'correlation' ? 0.999999 : 100}
          min={0.000001}
          step={0.05}
        />
      )}
      {mode !== 'power' && (
        <Decimal
          name="target"
          label={tr('目标检验力 1 − β', 'Target power 1 − β')}
          min={0.000001}
          max={0.999999}
          step={0.05}
        />
      )}
      {mode !== 'size' && (
        <IntegerField
          name="number"
          label={
            kind === 'independent' || kind === 'anova'
              ? tr('每组有效人数', 'Valid cases per group')
              : tr('有效样本量', 'Effective sample size')
          }
          min={2}
          max={1000000}
        />
      )}
      {mode === 'size' && (
        <Decimal
          name="loss"
          label={tr('预计流失率（%）', 'Expected attrition (%)')}
          max={99.99}
          step={1}
        />
      )}
      {(kind === 'independent' || kind === 'one' || kind === 'paired') && <Preview />}
    </>
  )
}
export function Power() {
  const tr = useText()

  const version = useAnalysisState((s) => s.version)
  return (
    <AnalysisForm<PowerOptions>
      key={version}
      calculate={powerReport}
      defaults={{
        kind: 'independent',
        mode: 'size',
        alpha: 0.05,
        target: 0.8,
        alternative: 'two',
        groups: 3,
        predictors: 4,
        tested: 1,
        loss: 0,
      }}
      note={tr(
        '无需导入数据。请根据已有研究或研究目标指定效应量',
        'Choose an effect size based on prior studies or your research goal.',
      )}
    >
      <Choice name="kind" label={tr('研究设计', 'Study design')} options={powerKinds(tr)} />
      <Choice name="mode" label={tr('计算目标', 'Solve for')} options={powerModes(tr)} />
      <Fields />
    </AnalysisForm>
  )
}
