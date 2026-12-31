import type { Estimator } from 'psychpen/sem'
import { useState } from 'react'

import { useText } from '../../hooks/useLanguage'
import { semSettings } from '../../lib/calculates/advancedSem'
import { tx } from '../../lib/locale'
import { DraftFields, Field, FieldList, useForm, useFormStore, useWatch } from '../controls/Form'
import { Input } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { FieldAction } from '../widgets/FieldAction'
import { BlockList, Choice, VariableField } from './AnalysisForm'

type Kind = 'longitudinal' | 'secondOrderInvariance' | 'mimic' | 'interaction'
type Draft = {
  estimator: Estimator
  waves: string[][]
  factors: { name: string; items: string[] }[]
  group: string
  referenceGroup?: string
  causes: string[]
  targets?: string[]
  predictor: string[]
  moderator: string[]
  stage: 'none' | 'first' | 'second'
  mediatorItems: string[]
  mediator: string
  outcome: string
}

function generate(kind: Kind, draft: Draft) {
  const { estimator, stage, outcome } = draft
  if (kind === 'longitudinal') {
    const waves = Object.fromEntries(draft.waves.map((items, i) => ['T' + (i + 1), { F: items }]))
    return { kind, estimator, waves, reference: 'T1' }
  }
  if (kind === 'interaction') {
    const factors = {
      X: draft.predictor,
      W: draft.moderator,
      ...(stage === 'second' && { M: draft.mediatorItems }),
    }
    return {
      kind,
      estimator,
      factors,
      predictor: 'X',
      moderator: 'W',
      outcome,
      ...(stage !== 'none' && { stage, mediator: stage === 'second' ? 'M' : draft.mediator }),
      values: [-1, 0, 1],
    }
  }
  const factors = Object.fromEntries(draft.factors.map(({ name, items }) => [name, items]))
  if (Object.keys(factors).length !== draft.factors.length)
    throw new Error(tx('因子名称不能重复', 'Use a different name for each factor.'))
  if (kind === 'secondOrderInvariance')
    return {
      kind,
      estimator,
      factors,
      group: draft.group,
      referenceGroup: draft.referenceGroup || undefined,
    }
  const { causes, targets } = draft
  const dif = targets?.flatMap((item) => causes.map((cause) => ({ item, cause })))
  return { kind, estimator, factors, causes, dif }
}

function WaveFields() {
  const tr = useText()
  return (
    <>
      <p className="field-note">
        {tr(
          '每人一行。按相同顺序为各波次选择至少三题。默认以首波为参照，在 JSON 中可更改 reference、增加因子或用 release 释放约束。',
          'Use one row per person. Select at least three items in matching order at each wave. The first wave is the reference. Edit reference, add factors or specify release in the JSON.',
        )}
      </p>
      <FieldList name="waves">
        {(fields, { add, remove }) => (
          <>
            {fields.map(({ name, key }) => (
              <VariableField
                key={key}
                name={[name]}
                multiple
                label={tr('波次 T{0}', 'Wave T{0}', name + 1)}
              />
            ))}
            <div className="mb-4 flex flex-wrap gap-2">
              <FieldAction add onClick={() => add([])}>
                {tr('添加波次', 'Add wave')}
              </FieldAction>
              {fields.length > 2 && (
                <FieldAction onClick={() => remove(fields.length - 1)}>
                  {tr('删除末次测量', 'Remove last wave')}
                </FieldAction>
              )}
            </div>
          </>
        )}
      </FieldList>
    </>
  )
}

function InteractionFields() {
  const tr = useText()
  const stage = useWatch<Draft['stage']>('stage')
  return (
    <>
      <p className="field-note">
        {tr(
          '每个因子至少三题，交互的两个因子须等长，按顺序配对。可在 JSON 的 values 中设置中心化后的 W 取值，以首题为单位。',
          'Choose at least three items per factor. Pair the interacting factors by position using equal numbers of items. Edit values in the JSON for centered W in first-item units.',
        )}
      </p>
      <VariableField
        name="predictor"
        multiple
        label={tr('预测因子 X 的指标', 'Predictor X indicators')}
      />
      <VariableField
        name="moderator"
        multiple
        label={tr('调节因子 W 的指标', 'Moderator W indicators')}
      />
      <Choice
        name="stage"
        label={tr('调节路径', 'Moderated path')}
        options={{
          none: tr('X → Y（无中介）', 'X → Y (no mediator)'),
          first: tr('X → M（第一阶段）', 'X → M (first stage)'),
          second: tr('M → Y（第二阶段）', 'M → Y (second stage)'),
        }}
      />
      {stage === 'first' && (
        <VariableField name="mediator" label={tr('连续中介变量', 'Continuous mediator')} />
      )}
      {stage === 'second' && (
        <VariableField
          name="mediatorItems"
          multiple
          label={tr('中介因子 M 的指标', 'Mediator M indicators')}
        />
      )}
      <VariableField name="outcome" label={tr('连续结果变量', 'Continuous outcome')} />
    </>
  )
}

function BuilderFields({ kind }: { kind: Kind }) {
  const tr = useText()
  const form = useFormStore()
  const moments = useWatch<string>('moments')
  const [issue, setIssue] = useState('')
  const draft = useForm<Draft>({
    estimator: 'MLR',
    waves: [[], []],
    stage: 'none',
    factors: Array.from({ length: kind === 'secondOrderInvariance' ? 3 : 1 }, (_, i) => ({
      name: 'F' + (i + 1),
      items: [],
    })),
  })
  function fill() {
    setIssue('')
    const values = draft.validate()
    if (!values) return
    try {
      const models = JSON.stringify([generate(kind, values)], null, 2)
      semSettings({ models, moments })
      form.setFieldValue('models', models)
    } catch (error) {
      setIssue(error instanceof Error ? error.message : tr('请检查选项', 'Check the settings.'))
    }
  }
  return (
    <DraftFields store={draft}>
      <Choice
        name="estimator"
        label={tr('估计方法', 'Estimator')}
        options={{
          ML: 'ML',
          MLR: 'MLR',
          ...((kind === 'longitudinal' || kind === 'mimic') && {
            WLSMV: tr('WLSMV · 有序题', 'WLSMV · Ordinal items'),
          }),
        }}
      />
      {kind === 'longitudinal' && <WaveFields />}
      {kind === 'interaction' && <InteractionFields />}
      {kind === 'secondOrderInvariance' && (
        <>
          <VariableField name="group" kind="group" label={tr('分组列', 'Grouping column')} />
          <Field
            name="referenceGroup"
            label={tr('参照组标签（默认首组）', 'Reference label (first group by default)')}
          >
            <Input />
          </Field>
          <p className="field-note">
            {tr(
              '指定至少三个一阶因子。可在 JSON 的 release 中按组别、题目或一阶因子释放约束。',
              'Specify at least three first-order factors. Use release in the JSON to free constraints by group and item or first-order factor.',
            )}
          </p>
          <BlockList factors />
        </>
      )}
      {kind === 'mimic' && (
        <>
          <BlockList factors />
          <VariableField name="causes" multiple label={tr('预测变量', 'Causes')} />
          <VariableField
            name="targets"
            multiple
            optional
            label={tr('检验 DIF 的题目', 'Items to test for DIF')}
          />
          <p className="field-note">
            {tr(
              '每个因子至少三题，保留至少一道锚题。默认检验所选预测变量到所选题目的全部直接路径，可编辑 JSON 中的 dif 调整。',
              'Choose at least three items per factor and keep at least one anchor. Edit dif in the JSON to restrict which causes have direct paths to the selected items.',
            )}
          </p>
        </>
      )}
      <p className="field-note">
        {tr(
          '仅使用原始记录。生成后会替换下方模型，运行时以下方 JSON 为准。',
          'Use individual observations only. Generating replaces the models below. The analysis uses the JSON below.',
        )}
      </p>
      {issue && (
        <p className="field-error" role="alert">
          {issue}
        </p>
      )}
      <FieldAction onClick={fill}>{tr('生成模型', 'Generate model')}</FieldAction>
    </DraftFields>
  )
}

export function ExtendedSemBuilder() {
  const tr = useText()
  const [kind, setKind] = useState<Kind>('longitudinal')
  return (
    <details className="mb-4">
      <summary className="cursor-pointer font-semibold">
        {tr('等价性、MIMIC 与潜变量交互', 'Invariance, MIMIC and latent interactions')}
      </summary>
      <Field label={tr('分析类型', 'Analysis type')}>
        <Select<Kind>
          value={kind}
          onChange={setKind}
          aria-label={tr('分析类型', 'Analysis type')}
          options={[
            {
              value: 'longitudinal',
              label: tr('纵向测量等价性', 'Longitudinal measurement invariance'),
            },
            {
              value: 'secondOrderInvariance',
              label: tr('二阶因素测量等价性', 'Second-order measurement invariance'),
            },
            {
              value: 'mimic',
              label: tr('MIMIC 与差异项目功能', 'MIMIC and differential item functioning'),
            },
            {
              value: 'interaction',
              label: tr('潜变量调节和有调节的中介', 'Latent moderation and moderated mediation'),
            },
          ]}
        />
      </Field>
      <BuilderFields key={kind} kind={kind} />
    </details>
  )
}
