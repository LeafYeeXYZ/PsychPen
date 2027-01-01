import type { Estimator, MeasurementOptions } from 'psychpen/sem'
import { useState } from 'react'

import { useText } from '../../hooks/useLanguage'
import { semSettings } from '../../lib/calculates/advancedSem'
import { tx } from '../../lib/locale'
import { dateSeed } from '../../lib/utils'
import { DraftFields, Field, useForm, useFormStore, useWatch } from '../controls/Form'
import { Input, NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { FieldAction } from '../widgets/FieldAction'
import { BlockList, Choice, Seed, VariableField } from './AnalysisForm'

type Block = { name: string; items: string[] }
type Draft = {
  kind: MeasurementOptions['kind'] | 'esem' | 'bifactorEsem'
  estimator: Estimator
  factors: Block[]
  methods: Block[]
  general: string
  items: string[]
  count: number
  outcome?: string
  bootstrap: number
  seed: number
}

function groups(rows: Block[]) {
  const result = Object.fromEntries(rows.map(({ name, items }) => [name, items]))
  if (Object.keys(result).length !== rows.length)
    throw new Error(tx('因子名称不能重复', 'Use a different name for each factor.'))
  return result
}

function generate(draft: Draft, moments?: string) {
  const { kind, estimator, bootstrap, seed } = draft
  const model =
    kind === 'esem' || kind === 'bifactorEsem'
      ? {
          kind: 'esem',
          estimator,
          items: draft.items,
          factors: draft.count,
          outcome: draft.outcome,
          rotation: kind === 'esem' ? 'varimax' : 'biquartimin',
        }
      : {
          kind,
          estimator,
          factors: groups(draft.factors),
          general: draft.general,
          methods: draft.methods && groups(draft.methods),
          ...(bootstrap ? { bootstrap, seed } : {}),
        }
  const models = JSON.stringify([model], null, 2)
  semSettings({ models, moments })
  return models
}

function blocks(prefix: string, count: number) {
  return Array.from({ length: count }, (_, i) => ({ name: prefix + (i + 1), items: [] }))
}

export function MeasurementBuilder() {
  const tr = useText()
  const form = useFormStore()
  const moments = useWatch<string>('moments')
  const models = useWatch<string>('models')
  const [issue, setIssue] = useState('')
  const draft = useForm<Draft>({
    kind: 'cfa',
    factors: blocks('F', 1),
    methods: blocks('M', 1),
    general: 'G',
    estimator: moments?.trim() ? 'ML' : 'MLR',
    count: 3,
    bootstrap: 0,
    seed: dateSeed(),
  })
  const kind = useWatch('kind', draft)
  const bootstrap = useWatch('bootstrap', draft)
  const exploratory = kind === 'esem' || kind === 'bifactorEsem'
  function fill() {
    setIssue('')
    const values = draft.validate()
    if (!values) return
    try {
      form.setFieldValue('models', generate(values, moments))
    } catch (error) {
      setIssue(error instanceof Error ? error.message : tr('请检查选项', 'Check the settings.'))
    }
  }
  return (
    <details className="mb-4">
      <summary className="cursor-pointer font-semibold">
        {tr('构建测量模型', 'Build a measurement model')}
      </summary>
      <DraftFields store={draft}>
        <Field name="kind" label={tr('测量模型', 'Measurement model')}>
          <Select<Draft['kind']>
            options={[
              { value: 'cfa', label: tr('一阶 CFA 与信效度', 'First-order CFA and validity') },
              { value: 'secondOrder', label: tr('二阶 CFA', 'Second-order CFA') },
              { value: 'bifactor', label: tr('双因子模型', 'Bifactor') },
              { value: 'method', label: tr('方法因子', 'Method factors') },
              { value: 'mtmm', label: tr('多特质多方法 (MTMM)', 'Multitrait–multimethod (MTMM)') },
              { value: 'esem', label: 'ESEM · Varimax' },
              { value: 'bifactorEsem', label: 'Bifactor-ESEM · Biquartimin' },
            ]}
            onChange={(value) => {
              if (
                (value === 'esem' || value === 'bifactorEsem') &&
                draft.read('estimator') === 'WLSMV'
              )
                draft.setFieldValue('estimator', 'MLR')
              for (const [key, prefix, required] of [
                [
                  'factors',
                  'F',
                  value === 'mtmm' || value === 'bifactor' || value === 'secondOrder',
                ],
                ['methods', 'M', value === 'mtmm'],
              ] as const) {
                const rows = draft.snapshot()[key]
                if (required && rows && rows.length < 3)
                  draft.setFieldValue(key, [...rows, ...blocks(prefix, 3).slice(rows.length)])
              }
              setIssue('')
            }}
          />
        </Field>
        <Choice
          name="estimator"
          label={tr('估计方法', 'Estimator')}
          options={{
            ML: 'ML',
            MLR: 'MLR',
            ...(!exploratory && { WLSMV: tr('WLSMV · 有序题', 'WLSMV · Ordinal items') }),
          }}
        />
        {exploratory ? (
          <>
            <VariableField name="items" label={tr('连续指标', 'Continuous indicators')} multiple />
            <Field
              name="count"
              label={
                kind === 'esem'
                  ? tr('因子数', 'Factors')
                  : tr('因子数（含一般因子）', 'Factors including the general factor')
              }
              rules={[{ required: true }]}
            >
              <NumberInput integer min={kind === 'esem' ? 2 : 3} />
            </Field>
            <VariableField
              name="outcome"
              optional
              label={tr(
                '由全部因子共同预测的连续结果',
                'Continuous outcome predicted by all factors',
              )}
            />
          </>
        ) : (
          <>
            {(kind === 'secondOrder' || kind === 'bifactor') && (
              <Field
                name="general"
                label={
                  kind === 'secondOrder'
                    ? tr('二阶因子', 'Second-order factor')
                    : tr('一般因子', 'General factor')
                }
                rules={[{ required: true }]}
              >
                <Input />
              </Field>
            )}
            <p className="field-note">
              {kind === 'bifactor'
                ? tr(
                    '每题只分配给一个特定因子，一般因子载荷自动加入。至少三个特定因子，每个至少三题。',
                    'Assign each item to one specific factor. All items also load on the general factor. Use at least three specific factors with three or more items each.',
                  )
                : kind === 'secondOrder'
                  ? tr(
                      '至少三个一阶因子，每个至少两题。',
                      'Use at least three first-order factors with two or more items each.',
                    )
                  : tr('每题只分配给一个特质因子。', 'Assign each item to one trait factor.')}
            </p>
            <BlockList factors />
            {(kind === 'method' || kind === 'mtmm') && (
              <>
                <p className="field-note">
                  {kind === 'method'
                    ? tr(
                        '为每个方法因子选择至少三道受该方法影响的题。',
                        'Select at least three items affected by each method.',
                      )
                    : tr(
                        '至少三个特质和三种方法。每题归入一种方法，每个特质与方法组合至少有一题。',
                        'Use at least three traits and three methods. Assign each item to one method, with at least one item per trait–method combination.',
                      )}
                </p>
                <BlockList factors="methods" />
              </>
            )}
            {!moments?.trim() && (
              <>
                <Field
                  name="bootstrap"
                  label={tr('重抽样次数（0 或 100 至 10000）', 'Bootstrap draws (0 or 100–10,000)')}
                  rules={[{ required: true }]}
                >
                  <NumberInput min={0} max={10000} integer step={100} />
                </Field>
                {!!bootstrap && <Seed />}
              </>
            )}
          </>
        )}
        <p className="field-note">
          {models
            ? tr(
                '生成后将替换下方模型，运行时以下方 JSON 为准。',
                'Generating replaces the models below. The analysis uses the JSON below.',
              )
            : tr(
                '生成后可编辑下方 JSON，再运行分析。',
                'Generate the model, edit the JSON below if needed, then run the analysis.',
              )}
        </p>
        {issue && (
          <p className="field-error" role="alert">
            {issue}
          </p>
        )}
        <FieldAction onClick={fill}>{tr('生成模型', 'Generate model')}</FieldAction>
      </DraftFields>
    </details>
  )
}
