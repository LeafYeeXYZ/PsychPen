import { Calculator, Download, Upload, ArrowRight, Plus, X } from 'lucide-react'
import type { ScaleDimension, ScalePartScore } from 'psychpen/reliability'
import { useRef, useState, useMemo, useDeferredValue } from 'react'

import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import { useNav, VARIABLE_SUB_PAGES_LABELS as pages } from '../../hooks/useNav'
import { downloadFile } from '../../lib/download'
import { tx } from '../../lib/locale'
import { suggestRole, uniqueRole } from '../../lib/study/fields'
import { scaleTemplate } from '../../lib/study/scaleSchema'
import {
  batchScorer,
  captureRule,
  describeRule,
  validateScoreNames,
  type ScaleRule,
} from '../../lib/study/score'
import type { DataRow, Variable } from '../../types'
import { Activity } from '../widgets/Activity'
import {
  Choose,
  Count,
  ResultGrid,
  StudySelect,
  errorMessage,
  readNumber,
  useConfirmChange,
  words,
} from './shared'

function defaults(cols: Variable[]): ScaleRule {
  const fields = useData.getState().study?.fields ?? []
  const roles = new Map(fields.map((f) => [f.name, f.role]))
  const items = cols
    .filter(
      (c) => !c.derived && !c.scored && (roles.get(c.name) ?? suggestRole(c.name)) === '量表题目',
    )
    .map((c) => c.name)
  const limits = fields.find((v) => v.role === '量表题目' && v.lower !== undefined)
  const duration = uniqueRole(fields, '答题时长')
  return {
    name: tx('量表分', 'ScaleScore'),
    items,
    reverse: [],
    lower: limits?.lower ?? 1,
    upper: limits?.upper ?? 5,
    aggregate: 'mean',
    minimum: items.length || 1,
    missing: [],
    duration: duration || undefined,
  }
}
function countsFor(name: string, minimum: number, items: number, dimension = false) {
  return { name, minimum, items, dimension, valid: 0, held: 0, missing: 0, flagged: 0 }
}
function tally(count: ReturnType<typeof countsFor>, part: ScalePartScore, flagged = part.straight) {
  if (part.score !== undefined) count.valid++
  if (part.invalid.length) count.held++
  if (part.gaps.length) count.missing++
  if (flagged) count.flagged++
}
function inspect(data: DataRow[], cols: Variable[], rules: ScaleRule[]) {
  try {
    validateScoreNames(cols, rules, true)
    const evaluate = batchScorer(cols, rules, true)
    const counts = rules.map((rule) => [
      countsFor(rule.name, rule.minimum, rule.items.length),
      ...(rule.dimensions ?? []).map((part) =>
        countsFor(part.name, part.minimum, part.items.length, true),
      ),
    ])
    for (const row of data) {
      evaluate(row).forEach((status, i) => {
        tally(counts[i][0], status, status.flagged)
        status.dimensions.forEach((part, j) => tally(counts[i][j + 1], part))
      })
    }
    return { evaluate, counts }
  } catch (e) {
    return { error: errorMessage(e) }
  }
}
function edit(rule: ScaleRule) {
  return {
    rule,
    codes: rule.missing.join(tx('，', ', ')),
    keepCodes: rule.itemMissing !== undefined,
  }
}

function selectItems(part: ScaleDimension, items: string[]) {
  return {
    items,
    minimum:
      part.minimum === part.items.length
        ? items.length || 1
        : Math.max(1, Math.min(part.minimum, items.length)),
  }
}

function Aggregation({
  part,
  update,
}: {
  part: ScaleDimension
  update: (change: Partial<ScaleDimension>) => void
}) {
  const tr = useText()
  return (
    <div className="study-pair">
      <label>
        {tr('最低有效题数', 'Minimum valid items')}
        <input
          type="number"
          min={1}
          max={part.items.length || 1}
          value={Number.isFinite(part.minimum) ? part.minimum : ''}
          onChange={(e) => update({ minimum: e.target.valueAsNumber })}
        />
      </label>
      <StudySelect<ScaleRule['aggregate']>
        title={tr('计分方式', 'Scoring method')}
        value={part.aggregate}
        set={(aggregate) => update({ aggregate })}
        choices={[
          ['mean', tr('有效题均分', 'Mean')],
          ['sum', tr('有效题合计', 'Sum')],
        ]}
      />
    </div>
  )
}
function Dimensions({
  rule,
  set,
}: {
  rule: ScaleRule
  set: (dimensions: ScaleDimension[]) => void
}) {
  const tr = useText()
  const parts = rule.dimensions ?? []
  function add() {
    let index = parts.length + 1
    const name = () => tr('{0}_维度{1}', '{0}_D{1}', rule.name, index)
    while (parts.some((p) => p.name === name())) index++
    set([...parts, { name: name(), items: [], aggregate: rule.aggregate, minimum: 1 }])
  }
  return (
    <>
      {parts.map((part, index) => {
        const update = (change: Partial<ScaleDimension>) =>
          set(parts.with(index, { ...part, ...change }))
        return (
          <fieldset key={index}>
            <legend>
              {tr(
                '维度 {0} · 已选 {1} 题',
                'Dimension {0} · Items: {1}',
                index + 1,
                part.items.length,
              )}
            </legend>
            <div className="flex items-center gap-2">
              <input
                aria-label={tr('维度 {0} 得分列名', 'Score name for dimension {0}', index + 1)}
                value={part.name}
                onChange={(e) => update({ name: e.target.value })}
              />
              <button
                type="button"
                className="action-button"
                aria-label={tr('移除维度 {0}', 'Remove dimension {0}', part.name)}
                onClick={() => set(parts.filter((_, i) => i !== index))}
              >
                <X size={15} />
              </button>
            </div>
            <div className="item-pick">
              {rule.items.map((name) => (
                <div key={name}>
                  <label>
                    <input
                      type="checkbox"
                      checked={part.items.includes(name)}
                      aria-label={tr('{0} 选择题目 {1}', 'Select {1} for {0}', part.name, name)}
                      onChange={() => update(selectItems(part, toggle(part.items, name)))}
                    />{' '}
                    {name}
                  </label>
                  <span className="text-xs">
                    {rule.reverse.includes(name) ? tr('反向', 'Reversed') : ''}
                  </span>
                </div>
              ))}
            </div>
            <Aggregation part={part} update={update} />
          </fieldset>
        )
      })}
      <button
        type="button"
        className="action-button self-start"
        disabled={!rule.items.length}
        onClick={add}
      >
        <Plus size={14} />
        {tr('添加维度', 'Add dimension')}
      </button>
    </>
  )
}
function toggle(items: string[], name: string) {
  return items.includes(name) ? items.filter((n) => n !== name) : [...items, name]
}
function numberCell(value: number | undefined) {
  return value === undefined ? '—' : String(Number(value.toFixed(5)))
}
export function Scale() {
  const tr = useText()

  const language = useLanguage()
  const cols = useData((s) => s.dataCols)
  const rows = useData((s) => s.data)
  const study = useData((s) => s.study)
  const saved = useMemo(
    () =>
      study?.recipe.steps.flatMap((step) =>
        step.kind === 'score' && cols.some((c) => c.name === step.rule.name && c.scored)
          ? [step.rule]
          : [],
      ) ?? [],
    [cols, study],
  )
  const { ask, dialog, disabled } = useConfirmChange()
  const [query, find] = useState('')
  const [message, inform] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const [drafts, set] = useState(() => {
    const batch = study?.lastScales?.flatMap((name) => saved.filter((entry) => entry.name === name))
    return batch?.length ? batch.map(edit) : [edit(saved.at(-1) ?? defaults(cols))]
  })
  const [index, select] = useState(0)
  const { rule: draft, codes, keepCodes } = drafts[index]
  const [loading, load] = useState(false)
  const [allRows, setAll] = useState(false)
  function update(current: ReturnType<typeof edit>) {
    set(drafts.with(index, current))
    inform('')
    setAll(false)
  }
  function patch(v: Partial<ScaleRule>) {
    update({
      rule: { ...draft, ...v },
      codes,
      keepCodes: v.items || 'duration' in v ? false : keepCodes,
    })
  }
  function switchTo(i: number) {
    select(i)
    find('')
    inform('')
  }
  function add() {
    const rule = defaults(cols)
    let n = drafts.length + 1
    while ([...saved, ...drafts.map((entry) => entry.rule)].some((r) => r.name === rule.name + n))
      n++
    set([...drafts, edit({ ...rule, name: rule.name + n, items: [], minimum: 1 })])
    switchTo(drafts.length)
    setAll(false)
  }
  const active = useMemo(
    () =>
      drafts.map(({ rule, codes: text, keepCodes: preserve }) => {
        const existing = saved.find((r) => r.name === rule.name)
        const english = existing ? existing.english : language === 'en' || undefined
        const current = { ...rule, missing: words(text), english }
        if (!preserve) return captureRule(current, cols)
        const use = new Set([...current.items, current.duration])
        return { ...current, itemMissing: current.itemMissing?.filter((c) => use.has(c.name)) }
      }),
    [cols, drafts, language, saved],
  )
  const deferred = useDeferredValue(active)
  const rules = deferred.length === active.length ? deferred : active
  const rule = rules[index]
  const large =
    (rows?.length ?? 0) *
      rules.reduce(
        (n, r) => n + r.items.length + (r.dimensions ?? []).reduce((m, d) => m + d.items.length, 0),
        0,
      ) >
    250000
  const preview = useMemo(
    () => (!large || allRows ? inspect(rows ?? [], cols, rules) : undefined),
    [rules, cols, rows, large, allRows],
  )
  const matching = cols.filter((c) => !c.derived && !c.scored && c.name.includes(query))
  const fields = study?.fields ?? []
  const mismatches = rules.map((entry) => {
    const names = new Set(entry.items)
    return fields.filter(
      (f) =>
        names.has(f.name) &&
        f.lower !== undefined &&
        (f.lower !== entry.lower || f.upper !== entry.upper),
    )
  })
  const mismatch = mismatches[index]
  const replacements = saved.filter((s) => rules.some((r) => r.name === s.name))
  const actionLabel = replacements.length
    ? tr('修订计分', 'Revise scoring')
    : tr('生成计分列', 'Create score columns')
  const old = saved.find((r) => r.name === rule.name)
  const subject =
    uniqueRole(fields, '记录号') || cols.find((c) => suggestRole(c.name) === '记录号')?.name
  async function read(source: File) {
    load(true)
    try {
      if (source.size > 1024 * 1024)
        throw new Error(tr('计分模板上限为 1 MiB', 'Scoring templates must be 1 MiB or smaller.'))
      const parsed: unknown = JSON.parse(await source.text())
      const result = scaleTemplate.safeParse(parsed)
      if (!result.success)
        throw new Error(
          tr('计分模板格式或版本不兼容', 'Unsupported scoring template format or version.'),
        )
      const loaded = Array.isArray(result.data) ? result.data : [result.data]
      batchScorer(cols, loaded)
      set(loaded.map(edit))
      switchTo(0)
      setAll(false)
      inform(
        tr(
          '已载入模板，请核对题目和缺失规则后再计分',
          'Template loaded. Check items and missing codes before scoring.',
        ),
      )
    } catch (e) {
      inform(errorMessage(e))
    } finally {
      load(false)
    }
  }
  function save() {
    const template = rules.length === 1 ? rule : rules
    const text = JSON.stringify(template, null, 2)
    if (
      !scaleTemplate.safeParse(template).success ||
      new TextEncoder().encode(text).length > 1024 * 1024
    ) {
      inform(tr('模板超出格式或大小限制', 'Check the template format and size.'))
      return
    }
    downloadFile(
      new Blob([text], { type: 'application/json' }),
      tr('PsychPen-量表计分模板.json', 'PsychPen-scoring-template.json'),
    )
  }
  function apply() {
    ask({
      label: actionLabel,
      body: (
        <>
          <p>
            {tr(
              '保留原题，生成得分、同向题目和核查列。',
              'Keep original items and add scores, keyed items and checks.',
            )}
          </p>
          {rules.map((r, i) => (
            <p key={r.name}>
              {describeRule(r, true)} ·{' '}
              {tr('可计分 {0} 行', 'Scorable rows: {0}', preview?.counts?.[i][0].valid)}
            </p>
          ))}
          {!!replacements.length && (
            <p>
              {tr(
                '将替换以下量表的计分规则和全部维度，并重算后续处理：{0}。要保留原得分，请修改列名。',
                'Replace these scales and all their dimensions, then rerun subsequent steps: {0}. Use new column names to keep existing scores.',
                replacements.map((r) => r.name).join(tr('、', ', ')),
              )}
            </p>
          )}
          {mismatches.some((list) => list.length > 0) && (
            <p className="sheet-warning">
              {tr(
                '量程与部分登记设置不同，本次使用表单中指定的上下界',
                'These bounds override the saved ranges for this analysis.',
              )}
            </p>
          )}
        </>
      ),
      action: () => useData.getState().applyScale(rules, !!replacements.length),
    })
  }
  const changeItem = (name: string) => {
    const items = toggle(draft.items, name)
    patch({
      ...selectItems(draft, items),
      reverse: draft.reverse.filter((n) => items.includes(n)),
      dimensions: draft.dimensions?.map((part) => ({
        ...part,
        ...selectItems(
          part,
          part.items.filter((n) => items.includes(n)),
        ),
      })),
    })
  }
  const numberInput = (key: 'lower' | 'upper', label: string) => (
    <label>
      {label}
      <input
        type="number"
        value={Number.isFinite(draft[key]) ? draft[key] : ''}
        onChange={(e) => patch({ [key]: e.target.valueAsNumber })}
      />
    </label>
  )
  const ready = rules === active && preview?.evaluate && !loading
  return (
    <div className="component-main study-page">
      <section className="component-form">
        <div className="panel-heading">
          <h1>
            <Calculator size={17} />
            {tr('量表计分', 'Scale scoring')}
          </h1>
          <span>{tr('共 {0} 行', 'Rows: {0}', rows?.length)}</span>
        </div>
        <div className="study-form">
          <div className="sheet-actions">
            <input
              ref={file}
              hidden
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void read(f)
              }}
            />
            <button
              type="button"
              className="action-button"
              disabled={loading}
              onClick={() => file.current?.click()}
            >
              {loading ? (
                <Activity variant="inline" label={tr('读取模板', 'Reading template')} />
              ) : (
                <>
                  <Upload size={14} />
                  {tr('载入模板', 'Load template')}
                </>
              )}
            </button>
            <button type="button" className="action-button" disabled={!ready} onClick={save}>
              <Download size={14} />
              {tr('保存模板', 'Save template')}
            </button>
          </div>
          {message && <p role="status">{message}</p>}
          {drafts.length > 1 && (
            <StudySelect<number>
              title={tr('本批量表', 'Scales in this batch')}
              choices={drafts.map(({ rule: entry }, i) => [
                i,
                tr(
                  '{0}. {1}（{2} 题）',
                  '{0}. {1} ({2} items)',
                  i + 1,
                  entry.name,
                  entry.items.length,
                ),
              ])}
              value={index}
              set={switchTo}
            />
          )}
          <div className="sheet-actions">
            <button type="button" className="action-button" onClick={add}>
              <Plus size={14} />
              {tr('添加量表', 'Add scale')}
            </button>
            {drafts.length > 1 && (
              <button
                type="button"
                className="action-button"
                onClick={() => {
                  set(drafts.filter((_, i) => i !== index))
                  switchTo(Math.max(0, index - 1))
                  setAll(false)
                }}
              >
                <X size={14} />
                {tr('移出本批', 'Remove from batch')}
              </button>
            )}
          </div>
          {!!saved.length && (
            <StudySelect
              title={tr('已应用的量表', 'Applied scales')}
              value=""
              set={(name) => {
                const open = drafts.findIndex((entry) => entry.rule.name === name)
                if (open !== -1 && open !== index) {
                  switchTo(open)
                  return
                }
                const picked = saved.find((v) => v.name === name)
                if (picked) {
                  update(edit(picked))
                  find('')
                }
              }}
              choices={[
                ['', tr('选择已有规则', 'Choose a saved rule')],
                ...saved.map((entry): [string, string] => [
                  entry.name,
                  tr('{0} · 至少 {1} 题', '{0} · Minimum {1} items', entry.name, entry.minimum),
                ]),
              ]}
            />
          )}
          <label>
            {tr('计分列名', 'Score column name')}
            <input value={draft.name} onChange={(e) => patch({ name: e.target.value })} />
          </label>
          <fieldset>
            <legend>
              {tr(
                '题目与方向 · 已选 {0} 题',
                'Items and direction · Selected: {0}',
                draft.items.length,
              )}
            </legend>
            <input
              value={query}
              type="search"
              placeholder={tr('查找源题', 'Find a source item')}
              aria-label={tr('查找源题', 'Find a source item')}
              onChange={(e) => find(e.target.value)}
            />
            <div className="item-pick">
              {matching.slice(0, 100).map((c) => (
                <div key={c.name}>
                  <label>
                    <input
                      type="checkbox"
                      aria-label={tr('选择题目 {0}', 'Select item {0}', c.name)}
                      checked={draft.items.includes(c.name)}
                      onChange={() => changeItem(c.name)}
                    />{' '}
                    {c.name}
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      aria-label={tr('反向题 {0}', 'Reverse item {0}', c.name)}
                      disabled={!draft.items.includes(c.name) || c.reversed}
                      checked={draft.reverse.includes(c.name)}
                      onChange={() => patch({ reverse: toggle(draft.reverse, c.name) })}
                    />
                    {c.reversed ? tr('已反向', 'Reversed') : tr('反向', 'Reverse')}
                  </label>
                </div>
              ))}
              {matching.length > 100 && (
                <p>
                  {tr(
                    '展示前 100 列，请搜索其余列',
                    'Showing the first 100 columns. Search for more.',
                  )}
                </p>
              )}
            </div>
          </fieldset>
          <div className="study-pair">
            {numberInput('lower', tr('量程下界', 'Minimum score'))}
            {numberInput('upper', tr('量程上界', 'Maximum score'))}
          </div>
          <Aggregation part={draft} update={patch} />
          <Dimensions rule={draft} set={(dimensions) => patch({ dimensions })} />
          <label>
            {tr('额外缺失编码', 'Additional missing codes')}
            <input
              placeholder={tr('逗号分隔，如 -99', 'Comma-separated, e.g. -99')}
              value={codes}
              onChange={(e) => {
                update({ ...drafts[index], codes: e.target.value })
              }}
            />
          </label>
          {draft.itemMissing !== undefined && (
            <label>
              <input
                type="checkbox"
                checked={keepCodes}
                onChange={(e) => update({ ...drafts[index], keepCodes: e.target.checked })}
              />{' '}
              {tr('沿用原规则的逐题缺失设置', 'Use saved missing codes by item')}
              {draft.itemMissing.length ? '' : tr('（未设置）', '(unset)')}
            </label>
          )}
          <details>
            <summary>{tr('作答时长核查', 'Response time checks')}</summary>
            <Choose
              title={tr('时长变量', 'Duration column')}
              value={draft.duration ?? ''}
              cols={cols.filter((c) => !c.derived && !c.scored)}
              optional
              set={(v) => patch({ duration: v || undefined })}
            />
            {draft.duration && (
              <div className="study-pair">
                {(['minTime', 'maxTime'] as const).map((k) => (
                  <label key={k}>
                    {k === 'minTime' ? tr('最短', 'Minimum') : tr('最长', 'Maximum')}
                    <input
                      type="number"
                      min={0}
                      value={draft[k] ?? ''}
                      onChange={(e) => patch({ [k]: readNumber(e.target.value) })}
                    />
                  </label>
                ))}
              </div>
            )}
          </details>
          <div className="study-commit">
            <button
              type="button"
              className="action-button primary"
              disabled={disabled || !ready}
              onClick={apply}
            >
              <Calculator size={15} />
              {actionLabel}
            </button>
          </div>
        </div>
      </section>
      <section className="study-content">
        <div className="study-title">
          <h2 className="wrap-anywhere">
            {rules.length > 1 && rule.name
              ? tr('{0} · 逐行预览', '{0} · Row preview', rule.name)
              : tr('逐行预览', 'Row preview')}
          </h2>
          <button
            type="button"
            className="action-button"
            onClick={() => useNav.getState().setVariableViewSubPage(pages.WAVES)}
          >
            {tr('追踪核查', 'Longitudinal checks')} <ArrowRight size={14} />
          </button>
        </div>
        <p>
          {tr(
            '按筛选和插值前的作答计分，排除缺失编码。反向分 = 上界 + 下界 − 原分。越界只影响包含该题的得分，直线作答和时长异常仅标记。',
            'Scoring uses original responses before filtering and imputation, excluding missing codes. Reversed score = upper + lower − original. Out-of-range responses withhold only scores using that item. Straightlining and unusual durations are flagged.',
          )}
        </p>
        {rules !== active ? (
          <Activity label={tr('正在预览计分', 'Previewing scores')} />
        ) : !preview ? (
          <button type="button" className="action-button" onClick={() => setAll(true)}>
            {tr('核对全部行', 'Check all rows')}
          </button>
        ) : !preview.evaluate ? (
          <p className="sheet-warning" role="status">
            {preview.error}
          </p>
        ) : (
          <>
            {rules.length > 1 || !!rule.dimensions?.length ? (
              <div className="review-grid">
                <table>
                  <thead>
                    <tr>
                      <th>{tr('量表或维度', 'Scale or dimension')}</th>
                      <th>{tr('最低有效题数', 'Minimum valid items')}</th>
                      <th>{tr('可计分', 'Scorable')}</th>
                      <th>{tr('含缺失', 'With missing values')}</th>
                      <th>{tr('越界待核查', 'Out of range')}</th>
                      <th>{tr('作答提示', 'Flagged')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.counts.flat().map((part) => (
                      <tr key={part.name}>
                        <td>
                          {part.dimension ? '　' : ''}
                          {part.name}
                        </td>
                        <td>
                          {part.minimum} / {part.items}
                        </td>
                        <td>{part.valid}</td>
                        <td>{part.missing}</td>
                        <td>{part.held}</td>
                        <td>{part.flagged}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <dl className="study-counts">
                <Count name={tr('可计分', 'Scorable')} value={preview.counts[0][0].valid} />
                <Count
                  name={tr('含缺失', 'With missing values')}
                  value={preview.counts[0][0].missing}
                />
                <Count name={tr('越界待核查', 'Out of range')} value={preview.counts[0][0].held} />
                <Count name={tr('作答提示', 'Flagged')} value={preview.counts[0][0].flagged} />
              </dl>
            )}
            <p>{describeRule(rule)}</p>
            {!!rule.itemMissing?.length && (
              <details>
                <summary>{tr('逐题缺失设置', 'Item-specific missing codes')}</summary>
                {rule.itemMissing.map((c) => (
                  <p key={c.name}>
                    {c.name}　{c.missingValues?.join(tr('、', ', '))}{' '}
                    {c.missingRange?.join(tr(' 至 ', ' to '))}
                  </p>
                ))}
              </details>
            )}
            {!!mismatch.length && (
              <p role="alert" className="sheet-warning">
                {mismatch.map((c) => c.name).join(tr('、', ', '))}{' '}
                {tr(
                  '的登记量程不同，请确认是否适用',
                  'have different saved bounds. Check the range.',
                )}
              </p>
            )}
            {old && (
              <p>
                {tr(
                  '上次规则　{0}。更改所有得分列名可保留两个版本。',
                  'Previous rule: {0}. Rename all scores to keep both versions.',
                  describeRule(old),
                )}
              </p>
            )}
            <ResultGrid
              total={rows?.length ?? 0}
              head={[
                tr('源记录', 'Record'),
                tr('有效题', 'Valid items'),
                tr('得分', 'Score'),
                tr('核查说明', 'Checks'),
                ...(rule.dimensions ?? []).flatMap((part) => [
                  part.name,
                  tr('{0} · 有效题', '{0} · Valid items', part.name),
                  tr('{0} · 核查', '{0} · Checks', part.name),
                ]),
                ...rule.items.map(
                  (n) => n + (rule.reverse.includes(n) ? tr(' · 反向', ' · Reversed') : ''),
                ),
              ]}
              row={(i) => {
                const row = rows?.[i] ?? {}
                const status = preview.evaluate(row)[index]
                return [
                  String(subject ? (row[subject] ?? i + 1) : i + 1),
                  status.count,
                  numberCell(status.score),
                  status.notes.join(tr('，', ', ')) || '—',
                  ...status.dimensions.flatMap((part) => [
                    numberCell(part.score),
                    part.count,
                    part.notes.join(tr('，', ', ')) || '—',
                  ]),
                  ...rule.items.map((n, k) => {
                    const raw = row[n] ?? tr('空白', 'Blank'),
                      value = numberCell(status.values[k])
                    return status.values[k] === undefined || rule.reverse.includes(n)
                      ? String(raw) + ' → ' + value
                      : value
                  }),
                ]
              }}
            />
            <p>
              {tr(
                '信度和项目分析选同向题目列，回归可选计分列。可按核查说明筛选',
                'Use the keyed items for reliability and item analysis, or the scale score for regression. Filter by the check column.',
              )}
            </p>
          </>
        )}
      </section>
      {dialog}
    </div>
  )
}
