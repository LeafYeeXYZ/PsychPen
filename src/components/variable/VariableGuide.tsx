import { Check, ListChecks } from 'lucide-react'
import type { ReactNode } from 'react'

import { useText, useLanguage } from '../../hooks/useLanguage'
import { useProcessing } from '../../hooks/useProcessing'
import { variableOptions, type VariableChange } from '../../lib/calculates/variableActions'
import { tx } from '../../lib/locale'
import { fieldText } from '../../lib/study/labels'
import { ALL_VARS_IDENTIFIER, type Variable } from '../../types'
import { Activity } from '../widgets/Activity'

function setting(
  col: Variable,
  kind: VariableChange['kind'],
  language: ReturnType<typeof useLanguage>,
) {
  if (kind === 'missing')
    return (
      [
        col.missingValues?.map(String).join(tx('、', ', ')),
        col.missingRange?.join(tx(' 至 ', ' to ')),
      ]
        .filter(Boolean)
        .join(tx('、', ', ')) || tx('未定义', 'None')
    )
  if (kind === 'interpolation')
    return col.missingMethod
      ? fieldText(col.missingMethod, language) + (col.missingRefer ? ' · ' + col.missingRefer : '')
      : tx('未插值', 'None')
  const child = col.subVars
  return (
    [
      child?.standard && tx('标准化', 'Standardize'),
      child?.center && tx('中心化', 'Center'),
      child?.discrete &&
        tx(
          '{0} · {1} 组',
          '{0} · {1} groups',
          fieldText(child.discrete.method, language),
          child.discrete.groups,
        ),
    ]
      .filter(Boolean)
      .join(tx('、', ', ')) || tx('未生成', 'None')
  )
}

export function VariableGuide({
  kind,
  cols,
  targets = [],
  reference,
  children,
}: {
  kind: VariableChange['kind']
  cols: Variable[]
  targets?: string[]
  reference?: string
  children: ReactNode
}) {
  const tr = useText()

  const language = useLanguage()
  const headings = {
    missing: tr('缺失编码', 'Missing codes'),
    interpolation: tr('插值方式', 'Imputation'),
    subVariables: tr('已有子变量', 'Derived columns'),
  }
  const all =
    targets.includes(ALL_VARS_IDENTIFIER) && !cols.some((col) => col.name === ALL_VARS_IDENTIFIER)
  const names = new Set(
    all
      ? variableOptions(cols, kind)
          .map((v) => v.value)
          .filter((n) => n !== reference)
      : targets,
  )
  const selected = cols.filter((col) => names.has(col.name))
  const list = selected.slice(0, 10)
  return (
    <div className="component-result variable-view">
      <section className="formula-guide">
        <h2 className="guide-title">
          <ListChecks size={18} aria-hidden />
          {tr('当前设置', 'Current settings')}
        </h2>
        {list.length ? (
          <>
            <div className="overflow-auto">
              <table
                aria-label={tr('所选变量的当前设置', 'Current settings for selected variables')}
              >
                <thead>
                  <tr>
                    <th>{tr('变量', 'Variable')}</th>
                    <th>{tr('有效', 'Valid')}</th>
                    <th>{tr('缺失', 'Missing')}</th>
                    <th>{headings[kind]}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((col) => (
                    <tr key={col.name}>
                      <th scope="row">{col.name}</th>
                      <td>{col.valid ?? '—'}</td>
                      <td>{col.missing ?? '—'}</td>
                      <td>{setting(col, kind, language)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="field-note">
              {tr('共选择 {0} 列', 'Columns selected: {0}', selected.length)}
              {selected.length > 10 ? tr('，仅显示前 10 列', ', showing the first 10') : ''}
              {tr(
                '。有效值包含已插值的记录，统计基于筛选前的数据',
                '. Counts use unfiltered data and include imputed values.',
              )}
            </p>
          </>
        ) : (
          <p>
            {tr(
              '选择变量后可查看有效记录数、缺失数和{0}',
              'Select variables to see valid and missing counts · {0}',
              headings[kind],
            )}
          </p>
        )}
        {children}
      </section>
    </div>
  )
}

export function VariableAction({ disabled, children }: { disabled: boolean; children: ReactNode }) {
  const tr = useText()

  const busy = useProcessing()
  return (
    <div className="form-actions">
      <button type="submit" disabled={disabled} className="action-button primary">
        {busy ? (
          <Activity variant="inline" label={tr('正在处理数据', 'Processing data')} />
        ) : (
          <>
            <Check size={16} aria-hidden />
            {children}
          </>
        )}
      </button>
    </div>
  )
}
