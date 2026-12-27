import { Check, ListChecks } from 'lucide-react'
import type { ReactNode } from 'react'

import { useProcessing } from '../../hooks/useProcessing'
import { variableOptions, type VariableChange } from '../../lib/calculates/variableActions'
import { ALL_VARS_IDENTIFIER, type Variable } from '../../types'
import { Activity } from '../widgets/Activity'

function setting(col: Variable, kind: VariableChange['kind']) {
  if (kind === 'missing')
    return (
      [col.missingValues?.map(String).join('、'), col.missingRange?.join(' 至 ')]
        .filter(Boolean)
        .join('、') || '未定义'
    )
  if (kind === 'interpolation')
    return col.missingMethod
      ? col.missingMethod + (col.missingRefer ? ' · ' + col.missingRefer : '')
      : '未插值'
  const child = col.subVars
  return (
    [
      child?.standard && '标准化',
      child?.center && '中心化',
      child?.discrete && `${child.discrete.method} · ${child.discrete.groups} 组`,
    ]
      .filter(Boolean)
      .join('、') || '未生成'
  )
}
const headings = { missing: '缺失编码', interpolation: '插值方式', subVariables: '已有子变量' }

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
          当前设置
        </h2>
        {list.length ? (
          <>
            <div className="overflow-auto">
              <table aria-label="所选变量的当前设置">
                <thead>
                  <tr>
                    <th>变量</th>
                    <th>有效</th>
                    <th>缺失</th>
                    <th>{headings[kind]}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((col) => (
                    <tr key={col.name}>
                      <th scope="row">{col.name}</th>
                      <td>{col.valid ?? '—'}</td>
                      <td>{col.missing ?? '—'}</td>
                      <td>{setting(col, kind)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="field-note">
              共选择 {selected.length} 列{selected.length > 10 ? '，仅显示前 10 列' : ''}
              。有效值包含已插值的记录，统计基于筛选前的数据
            </p>
          </>
        ) : (
          <p>选择变量后，可在这里核对有效记录数、缺失数和{headings[kind]}</p>
        )}
        {children}
      </section>
    </div>
  )
}

export function VariableAction({ disabled, children }: { disabled: boolean; children: ReactNode }) {
  const busy = useProcessing()
  return (
    <div className="form-actions">
      <button type="submit" disabled={disabled} className="action-button primary">
        {busy ? (
          <Activity variant="inline" label="正在处理数据" />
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
