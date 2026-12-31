import { ArrowDown, ArrowUp, X } from 'lucide-react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { correlationCorrections } from '../../lib/calculates/adjust'
import { runFactorial, type MultiOptions, type Within } from '../../lib/calculates/runFactorial'
import { Field, FieldList, useFormDisabled, useFormStore, useWatch } from '../controls/Form'
import { Input } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { FieldAction } from '../widgets/FieldAction'
import { VariableSelect } from '../widgets/VariableSelect'
import { AnalysisForm, Choice, VariableField } from './AnalysisForm'

const choices = (names: string[]) => names.map((value) => ({ value, label: value }))

const normalize = (s: string) => s.toLowerCase().replace(/[\s_.-]/g, '')

function Measures() {
  const tr = useText()
  const form = useFormStore()
  const disabled = useFormDisabled()
  const within = useWatch<Within[]>('within') ?? []
  const variables = useWatch<string[]>('variables') ?? []
  const columns = useData((s) => s.dataCols)
  const count = within.reduce((n, f) => n * f.levels.length, 1)
  const grid =
    count > 0 && count < 1000
      ? within.reduce<string[][]>(
          (rows, f) => rows.flatMap((row) => f.levels.map((v) => [...row, v])),
          [[]],
        )
      : []
  function match() {
    const names = columns.filter((c) => c.type === '等距或等比数据').map((c) => c.name)
    const result = grid.map((row) => {
      const hits = names.filter((v) => normalize(v) === normalize(row.join('')))
      return hits.length === 1 ? hits[0] : undefined
    })
    if (!grid.length || result.includes(undefined) || new Set(result).size !== grid.length) {
      form.setError(
        'variables',
        tr(
          '列名须依次包含各水平名，如“积极_前测”。请手动分配未匹配的列。',
          'Use the level names in order, e.g. Positive_Pre. Assign columns manually if names differ.',
        ),
      )
      return
    }
    form.setFieldValue('variables', result)
  }
  function move(from: number, to: number) {
    if (disabled || from === to || !variables[from] || !variables[to]) return
    const next = variables.slice()
    next.splice(to, 0, ...next.splice(from, 1))
    form.setFieldValue('variables', next)
  }
  return (
    <>
      <FieldList name="within">
        {(fields, { add, remove }) => (
          <div className="mb-4 flex flex-col gap-2">
            {fields.map(({ name, key }) => (
              <div key={key} className="border border-[var(--rule)] px-3 py-2">
                <div className="flex items-center gap-1">
                  <Field
                    className="mb-2! min-w-0 flex-1"
                    name={[name, 'name']}
                    label={tr('组内因素 {0}', 'Within-subjects factor {0}', name + 1)}
                    rules={[{ required: true, whitespace: true }]}
                  >
                    <Input />
                  </Field>
                  {fields.length > 1 && (
                    <FieldAction
                      aria-label={tr('删除因素 {0}', 'Remove factor {0}', name + 1)}
                      icon={<X size={15} />}
                      onClick={() => remove(name)}
                    />
                  )}
                </div>
                <Field
                  className="mb-1!"
                  name={[name, 'levels']}
                  label={tr('水平（{0}）', 'Levels ({0})', within[name].levels.length)}
                  rules={[
                    {
                      required: true,
                      min: 2,
                      message: tr('至少输入两个水平', 'Enter two or more levels'),
                    },
                  ]}
                >
                  <Select
                    mode="tags"
                    allowClear
                    placeholder={tr('输入水平名，按回车添加', 'Enter a level and press Enter')}
                  />
                </Field>
              </div>
            ))}
            <FieldAction add onClick={() => add({ name: 'F' + (fields.length + 1), levels: [] })}>
              {tr('添加组内因素', 'Add within-subjects factor')}
            </FieldAction>
          </div>
        )}
      </FieldList>
      <Field
        name="variables"
        label={
          count
            ? tr('测量列（{0}/{1}）', 'Measurements ({0}/{1})', variables.length, count)
            : tr('测量列', 'Measurements')
        }
        rules={[
          {
            required: true,
            len: count,
            message: !count
              ? tr('请先定义组内水平', 'Define the levels first')
              : tr('请按组合顺序选择 {0} 列', 'Select {0} columns in combination order', count),
          },
        ]}
      >
        <VariableSelect
          kind="numeric"
          mode="multiple"
          allowClear
          maxCount={count || undefined}
          disabled={!count}
          placeholder={
            count
              ? tr('按下表顺序多选', 'Select columns in the order below')
              : tr('请先定义组内水平', 'Define the levels first')
          }
        />
      </Field>
      {grid.length > 0 && (
        <div className="mb-4">
          <FieldAction onClick={match}>
            {tr('按水平名匹配列', 'Match columns by level names')}
          </FieldAction>
          <div className="mt-2 max-h-72 overflow-auto text-sm">
            {grid.map((row, i) => (
              <div
                key={JSON.stringify(row)}
                className="flex items-center gap-1 border-b border-[var(--rule)] py-1"
                draggable={!disabled && !!variables[i]}
                onDragStart={(e) =>
                  e.dataTransfer.setData('application/x-psychpen-measure', String(i))
                }
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const from = e.dataTransfer.getData('application/x-psychpen-measure')
                  if (from) move(Number(from), i)
                }}
              >
                <span className="min-w-0 flex-1 break-all">{row.join(' × ')}</span>
                <span className="min-w-0 flex-1 break-all">{variables[i] ?? '—'}</span>
                <FieldAction
                  disabled={!variables[i] || !i}
                  aria-label={tr('上移第 {0} 列', 'Move column {0} up', i + 1)}
                  icon={<ArrowUp size={14} />}
                  onClick={() => move(i, i - 1)}
                />
                <FieldAction
                  disabled={!variables[i + 1]}
                  aria-label={tr('下移第 {0} 列', 'Move column {0} down', i + 1)}
                  icon={<ArrowDown size={14} />}
                  onClick={() => move(i, i + 1)}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

function Options() {
  const tr = useText()
  const rows = useData((s) => s.dataRows)
  const between = useWatch<string[]>('between') ?? []
  const within = useWatch<Within[]>('within') ?? []
  const hold = useWatch<NonNullable<MultiOptions['hold']>>('hold') ?? []
  const factors = [
    ...within,
    ...between.map((name) => ({
      name,
      levels: [
        ...new Set(rows.flatMap((row) => (row[name] === undefined ? [] : [String(row[name])]))),
      ],
    })),
  ]
  const names = [...new Set(factors.map((f) => f.name).filter(Boolean))]
  const test = useWatch<string[]>('test') ?? []
  function select(name: string, title: string, multiple = false, items = names) {
    return (
      <Field name={name} label={title}>
        <Select
          mode={multiple ? 'multiple' : undefined}
          options={choices(items)}
          allowClear
          placeholder={multiple ? tr('可选', 'Optional') : tr('自动', 'Automatic')}
        />
      </Field>
    )
  }
  return (
    <>
      {factors.length >= 2 && factors.every((f) => f.levels.length >= 2) && (
        <p className="field-note">
          {tr('完整析因设计', 'Full factorial design')} ·{' '}
          {factors.map((f) => f.levels.length).join(' × ')}
        </p>
      )}
      <details className="my-4">
        <summary className="mb-3 cursor-pointer">
          {tr('边际均值与简单效应', 'Marginal means and simple effects')}
        </summary>
        {select(
          'marginal',
          tr('边际均值因素（默认全部）', 'Marginal means (all factors by default)'),
          true,
        )}
        {select('test', tr('检验因素', 'Term to test'), true)}
        {!!test.length && (
          <>
            {select(
              'by',
              tr('固定因素', 'Conditioning factors'),
              true,
              names.filter((v) => !test.includes(v)),
            )}
            <Choice
              name="correction"
              label={tr('多重比较', 'Multiple comparisons')}
              options={correlationCorrections(tr)}
            />
          </>
        )}
      </details>
      <details className="my-4">
        <summary className="mb-3 cursor-pointer">{tr('交互图', 'Interaction plot')}</summary>
        {select('x', tr('横轴', 'X-axis'))}
        {select('line', tr('分组线', 'Lines'))}
        {select('facet', tr('分面', 'Panels'))}
        <Choice
          name="error"
          label={tr('误差线', 'Error bars')}
          options={{ ci: '95% CI', se: 'SE', none: tr('无', 'None') }}
        />
        <FieldList name="hold">
          {(fields, { add, remove }) => (
            <>
              {fields.map(({ key, name }) => (
                <div className="flex items-center gap-1" key={key}>
                  <Field
                    className="min-w-0 flex-1"
                    name={[name, 'name']}
                    label={tr('因素', 'Factor')}
                    rules={[{ required: true }]}
                  >
                    <Select options={choices(names)} />
                  </Field>
                  <Field
                    className="min-w-0 flex-1"
                    name={[name, 'level']}
                    label={tr('固定水平', 'Fixed level')}
                    rules={[{ required: true }]}
                  >
                    <Select
                      options={choices(
                        factors.find((f) => f.name === hold[name]?.name)?.levels ?? [],
                      )}
                    />
                  </Field>
                  <FieldAction
                    aria-label={tr('移除固定水平', 'Remove fixed level')}
                    icon={<X size={15} />}
                    onClick={() => remove(name)}
                  />
                </div>
              ))}
              <FieldAction disabled={names.length - fields.length <= 2} add onClick={() => add({})}>
                {tr('固定其他因素的水平', 'Hold another factor constant')}
              </FieldAction>
            </>
          )}
        </FieldList>
        <p className="field-note">
          {tr('其余因素按水平等权平均。', 'Remaining factors are averaged with equal weights.')}
        </p>
      </details>
    </>
  )
}

export function Between() {
  const tr = useText()
  return (
    <AnalysisForm<MultiOptions>
      calculate={runFactorial}
      defaults={{ correction: 'holm', error: 'ci' }}
      note={tr(
        '至少选择两个组间因素，每个组合都需有观测。',
        'Choose at least two factors. Each combination needs data.',
      )}
    >
      <VariableField name="value" label={tr('因变量', 'Outcome')} />
      <VariableField
        name="between"
        kind="group"
        multiple
        label={tr('组间因素', 'Between-subjects factors')}
      />
      <Options />
    </AnalysisForm>
  )
}

export function Repeated() {
  const tr = useText()
  return (
    <AnalysisForm<MultiOptions>
      calculate={runFactorial}
      defaults={{
        within: [
          { name: 'A', levels: [] },
          { name: 'B', levels: [] },
        ],
        correction: 'holm',
        error: 'ci',
      }}
      note={tr(
        '每人一行，只纳入所有条件都有测量的被试。混合设计可添加组间因素。',
        'One row per participant. Only complete cases are included. Add between-subjects factors for mixed designs.',
      )}
    >
      <Measures />
      <VariableField
        name="between"
        kind="group"
        multiple
        optional
        label={tr('组间因素', 'Between-subjects factors')}
      />
      <Options />
    </AnalysisForm>
  )
}
