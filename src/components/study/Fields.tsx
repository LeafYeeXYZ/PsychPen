import { BookOpenCheck, ArrowRight, Check } from 'lucide-react'
import { matchesMissingCode } from 'psychpen/sheet'
import { useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import { useNav, VARIABLE_SUB_PAGES_LABELS as pages } from '../../hooks/useNav'
import { tx } from '../../lib/locale'
import { roles, suggestRole, type Field } from '../../lib/study/fields'
import { fieldText, scaleText } from '../../lib/study/labels'
import { ResultGrid, StudySelect, ResetButton, readNumber, useConfirmChange, words } from './shared'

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
        !!info.codes?.length &&
        info.codes.every((code) => c.missingValues?.some((v) => matchesMissingCode(v, code)))
      return {
        info,
        codes: (c.missingValues ?? [])
          .filter((v) => !useCodes || !info.codes?.some((x) => matchesMissingCode(v, x)))
          .join(tx('，', ', ')),
        range: !!c.missingRange,
        useCodes,
      }
    })
}
export function Fields() {
  const tr = useText()

  const language = useLanguage()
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
      label: tr('应用变量设置', 'Apply variable settings'),
      body: (
        <p>
          {tr(
            '应用 {0} 列角色和 {1} 列缺失规则，重算摘要与筛选。值标签只在数据表中显示，已有计分规则保持原样。',
            'Apply roles to {0} columns and missing rules to {1}. This updates summaries and filters. Value labels appear only in the grid. Existing scores retain their rules.',
            roleCount,
            rules,
          )}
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
          {tr('变量核对', 'Review variables')}
        </h1>
        <div className="sheet-actions">
          <ResetButton ask={ask} />
          <button
            type="button"
            className="action-button"
            onClick={() => useNav.getState().setVariableViewSubPage(pages.SCALE)}
          >
            {tr('量表计分', 'Scale scoring')} <ArrowRight size={15} />
          </button>
        </div>
      </div>
      <p>
        {sav
          ? tr(
              'SAV 标签和用户缺失编码需勾选后应用，系统缺失已识别。',
              'Select SAV labels and user-defined missing values to apply them. System missing values are detected automatically. ',
            )
          : ''}
        {tr(
          '可修改按列名推荐的角色。量程仅用于计分核对',
          'Edit suggested roles as needed. Score bounds are used for checks only.',
        )}
      </p>
      <div className="study-options">
        <input
          aria-label={tr('搜索变量名或标签', 'Search by name or label')}
          placeholder={tr('搜索变量名或标签', 'Search by name or label')}
          type="search"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <span>
          {subset.length} / {drafts.length} {tr('列', 'columns')}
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
            {tr('勾选全部 SAV 标签和缺失规则', 'Select all SAV labels and missing rules')}
          </button>
        )}
        <button type="button" className="action-button primary" disabled={disabled} onClick={apply}>
          <Check size={15} />
          {tr('应用变量设置', 'Apply variable settings')}
        </button>
      </div>
      <ResultGrid
        key={search}
        head={[
          tr('变量与标签', 'Variable and label'),
          tr('角色', 'Role'),
          tr('量程下界 / 上界', 'Score bounds'),
          tr('缺失编码 · 逗号分隔', 'Missing codes · comma-separated'),
          tr('值标签', 'Value labels'),
        ]}
        total={subset.length}
        row={(i) => {
          const d = subset[i],
            f = d.info,
            n = f.name,
            c = table.get(n)
          const bound = (k: 'lower' | 'upper') => (
            <input
              type="number"
              aria-label={
                n + (k === 'lower' ? tr('下界', 'Lower bound') : tr('上界', 'Upper bound'))
              }
              value={f[k] ?? ''}
              placeholder={k === 'lower' ? tr('下界', 'Lower bound') : tr('上界', 'Upper bound')}
              onChange={(e) => patch(d, {}, { [k]: readNumber(e.target.value) })}
            />
          )
          return [
            <>
              <strong>{n}</strong>
              {f.label && <p>{f.label}</p>}
              <p>
                {f.scale
                  ? scaleText(f.scale, language)
                  : c?.type === '等距或等比数据'
                    ? tr('数值', 'Value')
                    : tr('分类', 'Categorical')}{' '}
                {tr('· 有效', '· Valid')} {c?.valid}
              </p>
            </>,
            <StudySelect<(typeof roles)[number]>
              key="role"
              title={tr('{0}角色', 'Role of {0}', n)}
              hiddenLabel
              value={f.role ?? '未指定'}
              set={(role) => patch(d, {}, { role })}
              choices={roles.map((r) => [r, fieldText(r, language)])}
            />,
            <div key="bounds" className="study-bounds">
              {bound('lower')}
              {bound('upper')}
            </div>,
            <div key="codes" className="field-codes">
              <input
                aria-label={tr('{0}缺失编码', 'Missing codes for {0}', n)}
                value={d.codes}
                placeholder={tr('手动指定', 'Enter codes')}
                onChange={(e) => patch(d, { codes: e.target.value })}
              />
              {!!f.codes?.length && (
                <label>
                  <input
                    type="checkbox"
                    checked={d.useCodes}
                    onChange={(e) => patch(d, { useCodes: e.target.checked })}
                  />{' '}
                  SAV {f.codes.join(tr('、', ', '))}
                </label>
              )}
              {f.range && (
                <label>
                  <input
                    type="checkbox"
                    checked={d.range}
                    onChange={(e) => patch(d, { range: e.target.checked })}
                  />{' '}
                  SAV {f.range.join(tr(' 至 ', ' to '))}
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
                  {tr('显示值标签', 'Show value labels')}
                </label>
                <details>
                  <summary>
                    {f.values.length} {tr('个标签', 'labels')}
                  </summary>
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
