import { X } from 'lucide-react'

import { useAnalysisState } from '../../hooks/useAnalysisState'
import { useText } from '../../hooks/useLanguage'
import { summaryMethods, summaryReport, type SummaryOptions } from '../../lib/calculates/summary'
import { Field, FieldList, useWatch } from '../controls/Form'
import { Checkbox } from '../controls/Inputs'
import { AnalysisForm, Choice } from '../statistics/AnalysisForm'
import { FieldAction } from '../widgets/FieldAction'
import { SignificanceInput, TestDirection } from '../widgets/TestInputs'
import { independentSD, Numeric, positiveSD } from './Numeric'

function Sample({ group, known }: { group?: number | 'a' | 'b'; known?: boolean }) {
  const tr = useText()
  const method = useWatch<SummaryOptions['method']>('method')
  const field = (key: string) => (group === undefined ? key : [group, key])
  const check =
    known || group === undefined || method === 'welchAnova'
      ? positiveSD
      : group === 'b'
        ? independentSD(['a', 'sd'])
        : undefined
  return (
    <div className="grid grid-cols-3 gap-2">
      <Numeric name={field('n')} label="n" integer min={known ? 1 : 2} />
      <Numeric name={field('mean')} label={tr('均值', 'Mean')} />
      <Numeric
        key={method}
        name={field(known ? 'sigma' : 'sd')}
        label={known ? 'σ' : 'SD'}
        min={0}
        check={check}
      />
    </div>
  )
}

function Groups() {
  const tr = useText()
  return (
    <FieldList name="groups">
      {(fields, { add, remove }) => (
        <div className="mb-5">
          {fields.map(({ name, key }) => (
            <fieldset className="model-section" key={key}>
              <legend>
                <span className="flex items-center gap-2">
                  {tr('第 {0} 组', 'Group {0}', name + 1)}
                  {fields.length > 2 && (
                    <FieldAction
                      icon={<X size={14} aria-hidden />}
                      aria-label={tr('移除第 {0} 组', 'Remove group {0}', name + 1)}
                      onClick={() => remove(name)}
                    />
                  )}
                </span>
              </legend>
              <Sample group={name} />
            </fieldset>
          ))}
          <FieldAction add onClick={() => add({})}>
            {tr('添加组', 'Add group')}
          </FieldAction>
        </div>
      )}
    </FieldList>
  )
}

function Paired() {
  const tr = useText()
  const pairedMode = useWatch<SummaryOptions['pairedMode']>('pairedMode')
  return (
    <>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Numeric name="n" label={tr('配对数', 'Pairs')} min={2} integer />
        <Numeric name="meanDiff" label={tr('均值差 A − B', 'Mean difference A − B')} />
      </div>
      <Choice
        name="pairedMode"
        label={tr('差值标准差的来源', 'Source of the SD of differences')}
        options={{
          difference: tr('直接输入', 'Enter directly'),
          correlation: tr('由两次测量的 SD 和 r 推算', 'From both SDs and r'),
        }}
      />
      {pairedMode === 'correlation' ? (
        <div className="grid grid-cols-3 gap-2">
          <Numeric name="sdA" label="SD (A)" min={0} check={positiveSD} />
          <Numeric name="sdB" label="SD (B)" min={0} check={positiveSD} />
          <Numeric
            name="r"
            label="Pearson r"
            min={-1}
            max={1}
            check={(r, read) => {
              if (read('n') === 2 && r !== 1 && r !== -1)
                return tr('仅两对时，r 须为 ±1', 'With two pairs, r must equal ±1.')
              if (r === 1 && read('sdA') !== undefined && read('sdA') === read('sdB'))
                return tr('差值标准差须大于 0', 'SD of differences must be positive.')
            }}
          />
        </div>
      ) : (
        <Numeric
          name="sdDiff"
          label={tr('差值标准差', 'SD of differences')}
          min={0}
          check={positiveSD}
        />
      )}
    </>
  )
}

function Fields() {
  const tr = useText()
  const method = useWatch<SummaryOptions['method']>('method') ?? 'oneT'
  const known = method === 'oneZ' || method === 'independentZ'
  const single = method === 'oneT' || method === 'oneZ'
  const independent = method === 'independentT' || method === 'welchT' || method === 'independentZ'
  const test = single || independent || method === 'pairedT'
  return (
    <>
      {known && (
        <p className="field-note">
          {tr('σ 为已知的总体标准差。', 'σ is the known population SD.')}
        </p>
      )}
      {(single || method === 'mean') && <Sample known={known} />}
      {(independent || method === 'difference') && (
        <>
          <fieldset className="model-section">
            <legend>{tr('A 组', 'Group A')}</legend>
            <Sample group="a" known={known} />
          </fieldset>
          <fieldset className="model-section">
            <legend>{tr('B 组', 'Group B')}</legend>
            <Sample group="b" known={known} />
          </fieldset>
          {method === 'difference' && (
            <Field name="pooled">
              <Checkbox>{tr('假定方差相等', 'Assume equal variances')}</Checkbox>
            </Field>
          )}
        </>
      )}
      {method === 'pairedT' && <Paired />}
      {(method === 'anova' || method === 'welchAnova') && <Groups />}
      {(method === 'pearson' ||
        method === 'variance' ||
        method === 'sd' ||
        method === 'proportion') && (
        <div className="grid grid-cols-2 gap-2">
          <Numeric
            name="n"
            label={
              method === 'pearson'
                ? tr('有效配对数', 'Complete pairs')
                : tr('样本量', 'Sample size')
            }
            min={method === 'pearson' ? 3 : method === 'proportion' ? 1 : 2}
            integer
          />
          {method === 'pearson' ? (
            <Numeric name="r" label="Pearson r" min={-1} max={1} />
          ) : method === 'proportion' ? (
            <Numeric
              name="successes"
              label={tr('事件次数', 'Events')}
              min={0}
              integer
              check={(events, read) => {
                const n = read('n')
                if (typeof n === 'number' && n >= 1 && typeof events === 'number' && events > n)
                  return tr('事件次数不能超过样本量', 'Events cannot exceed sample size.')
              }}
            />
          ) : (
            <Numeric name="sd" label={tr('样本标准差', 'Sample SD')} min={0} check={positiveSD} />
          )}
        </div>
      )}
      {test ? (
        <>
          <Numeric
            name="mu"
            label={
              single
                ? tr('假设均值', 'Null mean')
                : tr('假设均值差 A − B', 'Null mean difference A − B')
            }
          />
          <TestDirection directionClassName="min-w-34! [&:lang(en)]:min-w-39!" />
        </>
      ) : (
        method !== 'welchAnova' && (
          <Field
            label={tr(
              '显著性水平 α（置信水平为 1 − α）',
              'Significance level α (confidence 1 − α)',
            )}
          >
            <SignificanceInput />
          </Field>
        )
      )}
    </>
  )
}

export function Summary() {
  const tr = useText()
  const version = useAnalysisState((s) => s.version)
  const initial = useAnalysisState((s) => s.initialValues)
  const defaults = {
    method: 'oneT',
    pairedMode: 'sdA' in initial ? 'correlation' : 'difference',
    mu: 0,
    alpha: 0.05,
    alternative: 'two.sided',
    pooled: false,
    groups: [{}, {}, {}],
  } as const
  return (
    <AnalysisForm<SummaryOptions> key={version} calculate={summaryReport} defaults={defaults}>
      <Choice name="method" label={tr('分析方法', 'Method')} options={summaryMethods(tr)} />
      <Fields />
    </AnalysisForm>
  )
}
