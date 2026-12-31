import { ChevronDown, X } from 'lucide-react'
import { structuralModel, type StructuralOptions } from 'psychpen/sem'
import { useMemo } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { encodeGroups } from '../../lib/calculates/groups'
import { Field, FieldList, useControl, useWatch } from '../controls/Form'
import { Select } from '../controls/Select'
import { FieldAction } from '../widgets/FieldAction'

type Choice = { nodes: string[]; label: string }

// A path is an array of column names. Keep it intact even when names contain arrows or separators.
function PathChoice({ choices, multiple }: { choices: Choice[]; multiple?: boolean }) {
  const tr = useText()
  const { field, attributes, disabled } = useControl()
  const selected: string[][] = multiple && Array.isArray(field?.value) ? field.value : []
  const ids = selected.map((nodes) => JSON.stringify(nodes))
  const options = choices.map(({ nodes, label }) => ({ nodes, label, id: JSON.stringify(nodes) }))
  const index = multiple ? -1 : options.findIndex((o) => o.id === JSON.stringify(field?.value))
  return (
    <>
      {selected.map((nodes, i) => {
        const label = options.find((o) => o.id === ids[i])?.label ?? nodes.join(' → ')
        return (
          <div key={ids[i]} className="mb-1 flex items-center justify-between gap-1 text-sm">
            <span className="wrap-anywhere">{label}</span>
            <FieldAction
              icon={<X size={15} />}
              aria-label={tr('移除 {0}', 'Remove {0}', label)}
              onClick={() => field?.update(selected.filter((_, k) => k !== i))}
            />
          </div>
        )
      })}
      <div className="native-select">
        <select
          {...attributes}
          className="max-w-full"
          disabled={disabled}
          value={index < 0 ? '' : index}
          data-empty={index < 0}
          onChange={(event) => {
            const { nodes } = options[Number(event.currentTarget.value)]
            field?.update(multiple ? [...selected, nodes] : nodes)
          }}
        >
          <option value="" disabled>
            {multiple ? tr('添加路径', 'Add path') : tr('选择间接路径', 'Choose an indirect path')}
          </option>
          {options.map(({ label, id }, i) => (
            <option key={id} value={i} disabled={ids.includes(id)}>
              {label}
            </option>
          ))}
        </select>
        <ChevronDown size={15} aria-hidden />
      </div>
    </>
  )
}

export function PathComparisons() {
  const tr = useText()
  const rows = useData((s) => s.dataRows)
  const group = useWatch<string>('group')
  const equations = useWatch<StructuralOptions['equations']>('equations')
  const factors = useWatch<StructuralOptions['factors']>('factors')
  const equal = useWatch<StructuralOptions['equalPaths']>('equalPaths')
  const contrasts = useWatch<StructuralOptions['indirectContrasts']>('indirectContrasts')
  const levels = useMemo(() => {
    if (!group) return []
    try {
      return encodeGroups(
        rows.filter((row) => row[group] != null),
        group,
        12,
      ).labels
    } catch {
      return []
    }
  }, [rows, group])
  const model = useMemo(() => {
    try {
      return equations && structuralModel({ factors, equations, group })
    } catch {
      // Incomplete equations have no paths to select yet. The form reports errors on submission.
      return undefined
    }
  }, [factors, equations, group])
  const paths =
    model?.edges.flatMap(({ from, to }) => {
      const label = from + ' → ' + to
      return [
        { nodes: [from, to], label: group ? tr('各组 · {0}', 'All groups · {0}', label) : label },
        ...levels.map((g) => ({ nodes: [from, to, g], label: g + ' · ' + label })),
      ]
    }) ?? []
  const indirect =
    model?.effects
      .filter((e) => e.kind === 'indirect')
      .map(({ nodes }) => ({
        nodes,
        label: nodes.join(' → '),
      })) ?? []
  const hasEquality = paths.length > 1 || !!equal?.length
  const pairs = indirect.filter(
    ({ nodes }) =>
      group ||
      indirect.some(
        ({ nodes: other }) =>
          other !== nodes && nodes[0] === other[0] && nodes.at(-1) === other.at(-1),
      ),
  )
  const hasContrast = !!pairs.length || !!contrasts?.length
  if (!hasEquality && !hasContrast) return null
  return (
    <>
      {hasEquality && (
        <FieldList name="equalPaths">
          {(fields, { add, remove }) => (
            <div className="mb-5 flex flex-col gap-2">
              {fields.length > 0 && (
                <p className="field-note">
                  {tr(
                    '每条约束内所选路径的非标准化系数相等。多组时选“各组”可将同一路径设为跨组相等。',
                    'Each constraint equates the selected unstandardized coefficients. Choose “All groups” to constrain one path across groups.',
                  )}
                </p>
              )}
              {fields.map(({ name, key }) => (
                <div key={key} className="flex items-start gap-1">
                  <Field
                    name={name}
                    label={tr('相等约束 {0}', 'Equality constraint {0}', name + 1)}
                    className="mb-0! min-w-0 flex-1"
                    rules={[
                      {
                        required: true,
                        type: 'array',
                        min: group ? 1 : 2,
                        message: tr('请选择至少两个路径系数', 'Choose at least two coefficients.'),
                      },
                    ]}
                  >
                    <PathChoice choices={paths} multiple />
                  </Field>
                  <FieldAction
                    icon={<X size={15} />}
                    aria-label={tr('删除约束 {0}', 'Remove constraint {0}', name + 1)}
                    onClick={() => remove(name)}
                  />
                </div>
              ))}
              <FieldAction add onClick={() => add([])}>
                {tr('添加路径相等约束', 'Add path equality constraint')}
              </FieldAction>
            </div>
          )}
        </FieldList>
      )}
      {hasContrast && (
        <FieldList name="indirectContrasts">
          {(fields, { add, remove }) => (
            <div className="mb-5 flex flex-col gap-2">
              {fields.map(({ name, key }) => (
                <div
                  key={key}
                  className="border border-[var(--rule)] bg-[var(--surface)] px-3 py-2"
                >
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <strong className="text-sm">
                      {tr(
                        '间接效应差 {0}（A − B）',
                        'Indirect effect contrast {0} (A − B)',
                        name + 1,
                      )}
                    </strong>
                    <FieldAction
                      icon={<X size={15} />}
                      aria-label={tr('删除效应差 {0}', 'Remove contrast {0}', name + 1)}
                      onClick={() => remove(name)}
                    />
                  </div>
                  {(['first', 'second'] as const).map((side, i) => (
                    <div key={side}>
                      <Field
                        name={[name, side]}
                        label={tr('路径 {0}', 'Path {0}', i ? 'B' : 'A')}
                        className="mb-2!"
                        rules={[{ required: true }]}
                      >
                        <PathChoice
                          choices={
                            i && contrasts?.[name]?.first
                              ? pairs.filter(({ nodes }) => {
                                  const first = contrasts[name].first
                                  return (
                                    first[0] === nodes[0] &&
                                    first.at(-1) === nodes.at(-1) &&
                                    (group || JSON.stringify(nodes) !== JSON.stringify(first))
                                  )
                                })
                              : pairs
                          }
                        />
                      </Field>
                      {(group || contrasts?.[name]?.[i ? 'secondGroup' : 'firstGroup']) && (
                        <Field name={[name, side + 'Group']} className="mb-2!">
                          <Select
                            allowClear
                            searchable
                            aria-label={tr('路径 {0} 的组别', 'Group for path {0}', i ? 'B' : 'A')}
                            placeholder={tr(
                              '两组都留空时逐组比较',
                              'Leave both groups blank to compare within each group',
                            )}
                            options={levels.map((value) => ({ value, label: value }))}
                          />
                        </Field>
                      )}
                    </div>
                  ))}
                </div>
              ))}
              <FieldAction add onClick={() => add({})}>
                {tr('比较特定间接效应', 'Compare specific indirect effects')}
              </FieldAction>
            </div>
          )}
        </FieldList>
      )}
    </>
  )
}
