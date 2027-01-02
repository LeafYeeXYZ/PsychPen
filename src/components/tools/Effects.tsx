import { ArrowRight } from 'lucide-react'

import { useAnalysisState } from '../../hooks/useAnalysisState'
import { useText } from '../../hooks/useLanguage'
import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../../hooks/useNav'
import {
  effectKinds,
  effectSources,
  effectsReport,
  powerFromEffects,
  type EffectsOptions,
} from '../../lib/calculates/effects'
import { Field, useWatch } from '../controls/Form'
import { AnalysisForm, Choice } from '../statistics/AnalysisForm'
import { SignificanceInput } from '../widgets/TestInputs'
import { independentSD, Numeric, positiveSD } from './Numeric'

function Groups({ convert = false }: { convert?: boolean }) {
  const tr = useText()
  return (
    <div className="grid grid-cols-2 gap-x-2">
      <Numeric name="nA" label={tr('A 组人数', 'Group A size')} min={2} integer />
      <Numeric name="nB" label={tr('B 组人数', 'Group B size')} min={2} integer />
      {!convert && (
        <>
          <Numeric name="sdA" label="SD (A)" min={0} />
          <Numeric name="sdB" label="SD (B)" min={0} check={independentSD('sdA')} />
        </>
      )}
    </div>
  )
}

function Conversion() {
  const tr = useText()
  const options = effectSources(tr)
  const from = useWatch<keyof typeof options>('from') ?? 'd'
  const independent = from === 'd' || from === 'r'
  return (
    <>
      <Choice name="from" label={tr('已知效应量', 'Known effect size')} options={options} />
      <Numeric
        key={from}
        name="value"
        label={tr('数值', 'Value')}
        min={from === 'r' ? -1 : from === 'd' ? undefined : 0}
        max={from === 'r' || from === 'eta2' ? 1 : undefined}
        check={(value) => {
          if (typeof value !== 'number') return
          if (from === 'r' && Math.abs(value) >= 1)
            return tr('换算 d 须满足 −1 < r < 1', 'Converting to d requires −1 < r < 1.')
          if (from === 'eta2' && (value < 0 || value >= 1))
            return tr('η² 须满足 0 ≤ η² < 1', 'Enter η² in [0, 1).')
        }}
      />
      {independent && <Groups convert />}
      <p className="field-note">
        {independent
          ? tr(
              'd 按 A − B 计算，点二列相关中 A 编码为 1，B 为 0。',
              'Use A − B for d. The point-biserial correlation codes A as 1 and B as 0.',
            )
          : tr('在 η²、f 和 f² 之间换算点估计。', 'Convert point estimates between η², f and f².')}
      </p>
    </>
  )
}

function Fields() {
  const tr = useText()
  const kind = useWatch<EffectsOptions['kind']>('kind') ?? 'independent'
  const paired = kind === 'paired'
  if (kind === 'convert') return <Conversion />
  return (
    <>
      {kind === 'independent' && (
        <>
          <Numeric name="difference" label={tr('均值差 A − B', 'Mean difference A − B')} />
          <Groups />
          <p className="field-note">
            {tr('Glass’s Δ 以 B 组为对照。', 'Group B is the control for Glass’s Δ.')}
          </p>
        </>
      )}
      {(paired || kind === 'one') && (
        <>
          <Numeric
            name="difference"
            label={
              paired
                ? tr('均值差 A − B', 'Mean difference A − B')
                : tr('样本均值 − 参考值', 'Sample mean − reference')
            }
          />
          <div className="grid grid-cols-2 gap-2">
            <Numeric
              name="n"
              label={paired ? tr('配对数', 'Pairs') : tr('样本量', 'Sample size')}
              min={2}
              integer
            />
            <Numeric
              name="sd"
              label={paired ? tr('差值标准差', 'SD of differences') : tr('样本标准差', 'Sample SD')}
              min={0}
              check={positiveSD}
            />
          </div>
        </>
      )}
      {kind === 'correlation' && (
        <div className="grid grid-cols-2 gap-2">
          <Numeric name="n" label={tr('有效配对数', 'Complete pairs')} min={3} integer />
          <Numeric name="r" label="Pearson r" min={-1} max={1} />
        </div>
      )}
      {(kind === 'anova' || kind === 'regression') && (
        <>
          <div className="grid grid-cols-2 gap-x-2">
            <Numeric name="fStatistic" label={tr('F 值', 'F statistic')} min={0} />
            <Numeric
              name="n"
              label={tr('总样本量', 'Total N')}
              min={3}
              integer
              check={(n, read) => {
                const df1 = Number(read('df1'))
                const df2 = Number(read('df2'))
                if (![df1, df2].every((df) => Number.isSafeInteger(df) && df > 0)) return
                if (typeof n === 'number' && n < df1 + df2 + 1)
                  return tr(
                    '总样本量至少为 {0}，请核对自由度',
                    'Check the degrees of freedom. N must be at least {0}.',
                    df1 + df2 + 1,
                  )
              }}
            />
            <Numeric name="df1" label={tr('分子自由度', 'Numerator df')} min={1} integer />
            <Numeric name="df2" label={tr('分母自由度', 'Denominator df')} min={1} integer />
          </div>
          <p className="field-note">
            {kind === 'anova'
              ? tr(
                  '适用于固定效应组间设计，不适用于 Welch 或重复测量。',
                  'Use a fixed-effects between-subjects design. Welch and repeated measures are unsupported.',
                )
              : tr(
                  '填写新增预测变量的 F 检验和完整模型的样本量。',
                  'Use the F test for the added predictors and the full model’s sample size.',
                )}
          </p>
        </>
      )}
      <Field label={tr('显著性水平（α）', 'Significance level (α)')}>
        <SignificanceInput />
      </Field>
    </>
  )
}

function PowerLink() {
  const tr = useText()
  const table = useAnalysisState((s) => s.tables?.[0])
  const values = useAnalysisState((s) => s.initialValues)
  if (!table) return null
  function link(label: string, destination?: 'anova' | 'regression') {
    const input = powerFromEffects(values, table, destination)
    if (!input) return null
    return (
      <button
        type="button"
        className="action-button"
        onClick={() => {
          useNav.getState().setToolsViewSubPage(TOOLS_VIEW_SUB_PAGES_LABELS.POWER)
          useAnalysisState.setState((s) => ({ initialValues: input, version: s.version + 1 }))
        }}
      >
        {label}
        <ArrowRight size={16} aria-hidden />
      </button>
    )
  }
  const label = tr('用于检验力与样本量', 'Use for power analysis')
  const single = link(label)
  if (single) return <div className="mb-4">{single}</div>
  const anova = link(tr('单因素方差分析 · f', 'One-way ANOVA · f'), 'anova')
  const regression = link(tr('回归 · f²', 'Regression · f²'), 'regression')
  if (!anova && !regression) return null
  return (
    <Field label={label}>
      <div className="flex flex-wrap gap-2">
        {anova}
        {regression}
      </div>
    </Field>
  )
}

export function Effects() {
  const tr = useText()
  const version = useAnalysisState((s) => s.version)
  const defaults = { kind: 'independent', alpha: 0.05, from: 'd' } as const
  return (
    <AnalysisForm<EffectsOptions> key={version} calculate={effectsReport} defaults={defaults}>
      <Choice
        name="kind"
        label={tr('研究设计或换算', 'Study design or conversion')}
        options={effectKinds(tr)}
      />
      <Fields />
      <PowerLink />
    </AnalysisForm>
  )
}
