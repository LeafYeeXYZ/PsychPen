import { BookOpenCheck, ArrowRight, Check } from 'lucide-react'
import { useState } from 'react'

import { useData } from '../../hooks/useData'
import { useNav, VARIABLE_SUB_PAGES_LABELS as pages } from '../../hooks/useNav'
import { roles, suggestRole, type Field } from '../../lib/study/fields'
import { ResultGrid, ResetButton, readNumber, useConfirmChange, words } from './shared'

type Draft = { info: Field; codes: string; range: boolean; useCodes: boolean }
function build() {
  const { study, dataCols } = useData.getState()
  const byName = new Map(study?.fields?.map((f) => [f.name, f]))
  return dataCols
    .filter((c) => !c.derived)
    .map((c): Draft => {
      const saved = byName.get(c.name)
      const info = { ...saved, name: c.name, role: saved?.role ?? suggestRole(c.name) }
      const useCodes =
        !!info.codes?.length && info.codes.every((code) => c.missingValues?.some((v) => v == code))
      return {
        info,
        codes: (c.missingValues ?? [])
          .filter((v) => !useCodes || !info.codes?.some((x) => x == v))
          .join('，'),
        range: !!c.missingRange,
        useCodes,
      }
    })
}
export function Fields() {
  const { ask, disabled, dialog } = useConfirmChange()
  const cols = useData((s) => s.dataCols)
  const [drafts, edit] = useState(build)
  const [search, find] = useState('')
  const subset = drafts.filter((d) =>
    (d.info.name + ' ' + (d.info.label ?? '')).toLowerCase().includes(search.toLowerCase()),
  )
  const roleCount = drafts.filter((d) => d.info.role !== '未指定').length
  const rules = drafts.filter((d) => d.range || d.codes.trim() || d.useCodes).length
  const sav = drafts.some(
    (d) =>
      d.info.codes?.length || d.info.range || d.info.values?.length || d.info.label || d.info.scale,
  )
  const table = new Map(cols.map((c) => [c.name, c]))
  function patch(target: Draft, updates: Partial<Draft>, fields?: Partial<Field>) {
    edit((all) =>
      all.map((d) => (d === target ? { ...d, ...updates, info: { ...d.info, ...fields } } : d)),
    )
  }
  function apply() {
    const updates = new Map(drafts.map((d) => [d.info.name, d]))
    const next = cols.map((c) => {
      const d = updates.get(c.name)
      if (!d) return c
      const values = [...words(d.codes), ...(d.useCodes ? (d.info.codes ?? []) : [])]
      return {
        ...c,
        missingValues: values.length ? values : undefined,
        missingRange: d.range ? d.info.range : undefined,
      }
    })
    const fields = drafts.map((d) => d.info)
    const retained = (useData.getState().study?.fields ?? []).filter((f) => !updates.has(f.name))
    ask({
      label: '应用变量设置',
      body: (
        <p>
          确认 {roleCount} 列的角色、{rules}{' '}
          列的缺失规则，并重新计算统计摘要与筛选。原始值保留，值标签只在数据表中显示。已有计分列保持当时的规则，可在量表计分中修订
        </p>
      ),
      action: () => useData.getState().updateData(next, [...fields, ...retained]),
    })
  }
  return (
    <section className="study-content field-review">
      <div className="study-title">
        <h1>
          <BookOpenCheck size={19} />
          变量核对
        </h1>
        <div className="sheet-actions">
          <ResetButton ask={ask} />
          <button
            type="button"
            className="action-button"
            onClick={() => useNav.getState().setVariableViewSubPage(pages.SCALE)}
          >
            量表计分 <ArrowRight size={15} />
          </button>
        </div>
      </div>
      <p>
        {sav ? 'SAV 标签和用户缺失编码需勾选后应用，系统缺失已识别。' : ''}
        角色根据列名建议，可手动修改。量程用于计分核对，不会改变原始分数
      </p>
      <div className="study-options">
        <input
          aria-label="搜索变量名或标签"
          placeholder="搜索变量名或标签"
          type="search"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <span>
          {subset.length} / {drafts.length} 列
        </span>
        {sav && (
          <button
            type="button"
            className="action-button"
            onClick={() =>
              edit((all) =>
                all.map((d) => ({
                  ...d,
                  useCodes: !!d.info.codes?.length,
                  range: !!d.info.range,
                  info: { ...d.info, showLabels: !!d.info.values?.length },
                })),
              )
            }
          >
            勾选全部 SAV 标签和缺失规则
          </button>
        )}
        <button type="button" className="action-button primary" disabled={disabled} onClick={apply}>
          <Check size={15} />
          应用变量设置
        </button>
      </div>
      <ResultGrid
        key={search}
        head={['变量与标签', '角色', '量程下界 / 上界', '缺失编码 · 逗号分隔', '值标签']}
        total={subset.length}
        row={(i) => {
          const d = subset[i],
            f = d.info,
            n = f.name,
            c = table.get(n)
          const bound = (k: 'lower' | 'upper') => (
            <input
              type="number"
              aria-label={n + (k === 'lower' ? '下界' : '上界')}
              value={f[k] ?? ''}
              placeholder={k === 'lower' ? '下界' : '上界'}
              onChange={(e) => patch(d, {}, { [k]: readNumber(e.target.value) })}
            />
          )
          return [
            <>
              <strong>{n}</strong>
              {f.label && <p>{f.label}</p>}
              <p>
                {f.scale ?? (c?.type === '等距或等比数据' ? '数值' : '分类')} · 有效 {c?.valid}
              </p>
            </>,
            <select
              key="role"
              aria-label={n + '角色'}
              value={f.role}
              onChange={(e) => patch(d, {}, { role: roles.find((r) => r === e.target.value) })}
            >
              {roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>,
            <div key="bounds" className="study-bounds">
              {bound('lower')}
              {bound('upper')}
            </div>,
            <div key="codes" className="field-codes">
              <input
                aria-label={n + '缺失编码'}
                value={d.codes}
                placeholder="手动指定"
                onChange={(e) => patch(d, { codes: e.target.value })}
              />
              {!!f.codes?.length && (
                <label>
                  <input
                    type="checkbox"
                    checked={d.useCodes}
                    onChange={(e) => patch(d, { useCodes: e.target.checked })}
                  />{' '}
                  SAV {f.codes.join('、')}
                </label>
              )}
              {f.range && (
                <label>
                  <input
                    type="checkbox"
                    checked={d.range}
                    onChange={(e) => patch(d, { range: e.target.checked })}
                  />{' '}
                  SAV {f.range.join(' 至 ')}
                </label>
              )}
            </div>,
            f.values?.length ? (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={!!f.showLabels}
                    onChange={(e) => patch(d, {}, { showLabels: e.target.checked })}
                  />{' '}
                  显示值标签
                </label>
                <details>
                  <summary>{f.values.length} 个标签</summary>
                  <div className="value-labels">
                    {f.values.map(([v, l]) => (
                      <p key={v}>
                        {v} · {l}
                      </p>
                    ))}
                  </div>
                </details>
              </>
            ) : (
              '—'
            ),
          ]
        }}
      />
      {dialog}
    </section>
  )
}
