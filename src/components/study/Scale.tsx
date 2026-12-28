import { Calculator, Download, Upload, ArrowRight } from 'lucide-react'
import { useRef, useState, useMemo, useDeferredValue } from 'react'

import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import { useNav, VARIABLE_SUB_PAGES_LABELS as pages } from '../../hooks/useNav'
import { downloadFile } from '../../lib/download'
import { tx } from '../../lib/locale'
import { scaleSchema } from '../../lib/records/transfer'
import { suggestRole, uniqueRole } from '../../lib/study/fields'
import { captureRule, describeRule, scorer, type ScaleRule } from '../../lib/study/score'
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

const example: Omit<ScaleRule, 'name'> = {
  items: ['Q1', 'Q2', 'Q3', 'Q4'],
  reverse: ['Q2'],
  lower: 1,
  upper: 5,
  minimum: 3,
  missing: [-99],
  aggregate: 'mean',
}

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
function inspect(data: DataRow[], cols: Variable[], rule: ScaleRule) {
  try {
    const evaluate = scorer(cols, rule)
    let valid = 0,
      held = 0,
      missing = 0,
      flagged = 0
    for (const row of data) {
      const status = evaluate(row)
      if (status.score !== undefined) valid++
      if (status.invalid.length) held++
      if (status.gaps.length) missing++
      if (status.flagged) flagged++
    }
    return { evaluate, valid, held, missing, flagged }
  } catch (e) {
    return { error: errorMessage(e) }
  }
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
  const saved =
    study?.recipe.steps.flatMap((step) =>
      step.kind === 'score' && cols.some((c) => c.name === step.rule.name && c.scored)
        ? [step.rule]
        : [],
    ) ?? []
  const { ask, dialog, disabled } = useConfirmChange()
  const [query, find] = useState('')
  const [message, inform] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const [draft, set] = useState<ScaleRule>(() => saved.at(-1) ?? defaults(cols))
  const [codes, editCodes] = useState(() => draft.missing.join(tr('，', ', ')))
  const [keepCodes, keep] = useState(draft.itemMissing !== undefined)
  const [loading, load] = useState(false)
  const [allRows, setAll] = useState(false)
  function patch(v: Partial<ScaleRule>) {
    if (v.items || 'duration' in v) keep(false)
    set((prev) => ({ ...prev, ...v }))
    inform('')
    setAll(false)
  }
  function choose(v: ScaleRule) {
    inform('')
    setAll(false)
    set(v)
    editCodes(v.missing.join(tr('，', ', ')))
    keep(v.itemMissing !== undefined)
    find('')
  }
  const existing = saved.find((r) => r.name === draft.name)
  const english = existing ? existing.english : language === 'en' || undefined
  const active = useMemo(() => {
    const current = { ...draft, missing: words(codes), english }
    if (!keepCodes) return captureRule(current, cols)
    const relevant = new Set([...current.items, current.duration])
    return { ...current, itemMissing: current.itemMissing?.filter((c) => relevant.has(c.name)) }
  }, [codes, cols, draft, keepCodes, english])
  const rule = useDeferredValue(active)
  const large = (rows?.length ?? 0) * rule.items.length > 250000
  const preview = useMemo(
    () => (!large || allRows ? inspect(rows ?? [], cols, rule) : undefined),
    [rule, cols, rows, large, allRows],
  )
  const matching = cols.filter((c) => !c.derived && !c.scored && c.name.includes(query))
  const fields = study?.fields ?? []
  const names = new Set(rule.items)
  const mismatch = fields.filter(
    (f) =>
      names.has(f.name) &&
      f.lower !== undefined &&
      (f.lower !== rule.lower || f.upper !== rule.upper),
  )
  const old = saved.find((r) => r.name === rule.name)
  const subject =
    uniqueRole(fields, '记录号') || cols.find((c) => suggestRole(c.name) === '记录号')?.name
  async function read(source: File) {
    load(true)
    try {
      if (source.size > 1024 * 1024)
        throw new Error(tr('计分模板上限为 1 MiB', 'Scoring templates must be 1 MiB or smaller.'))
      const parsed: unknown = JSON.parse(await source.text())
      const result = scaleSchema.safeParse(parsed)
      if (!result.success)
        throw new Error(
          tr('计分模板格式或版本不兼容', 'Unsupported scoring template format or version.'),
        )
      scorer(cols, result.data)
      choose(result.data)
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
    const text = JSON.stringify(rule, null, 2)
    if (
      !scaleSchema.safeParse(rule).success ||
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
      label: old ? tr('修订计分', 'Revise scoring') : tr('生成计分列', 'Create score columns'),
      body: (
        <>
          <p>{describeRule(rule, true)}</p>
          <p>
            {tr(
              '保留原题，生成得分、{0} 列同向题目和核查说明。可计分 {1} 行。',
              'Keep the original items and add a score, {0} keyed items and a check column. Scorable rows: {1}.',
              rule.items.length,
              preview?.valid,
            )}
          </p>
          {old && (
            <p>
              {tr(
                '将替换同名量表上一次的计分规则，并重算后续处理。历史报告仍可回看。若要并排保留两套得分，请取消并修改列名',
                'Replace the existing rule and rerun subsequent steps. Earlier reports remain available. To keep both scores, use a new column name.',
              )}
            </p>
          )}
          {!!mismatch.length && (
            <p className="sheet-warning">
              {tr(
                '量程与部分登记设置不同，本次使用表单中指定的上下界',
                'These bounds override the saved ranges for this analysis.',
              )}
            </p>
          )}
        </>
      ),
      action: () => useData.getState().applyScale(rule, !!old),
    })
  }
  const changeItem = (name: string) => {
    const items = toggle(draft.items, name)
    patch({
      items,
      reverse: draft.reverse.filter((n) => items.includes(n)),
      minimum:
        draft.minimum === draft.items.length
          ? items.length || 1
          : Math.max(1, Math.min(draft.minimum, items.length)),
    })
  }
  const numberInput = (key: 'lower' | 'upper' | 'minimum', label: string) => (
    <label>
      {label}
      <input
        type="number"
        value={Number.isFinite(draft[key]) ? draft[key] : ''}
        min={key === 'minimum' ? 1 : undefined}
        onChange={(e) => patch({ [key]: e.target.valueAsNumber })}
      />
    </label>
  )
  const ready = rule === active && preview?.evaluate && !loading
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
            {example.items.every((n) => cols.some((c) => c.name === n)) && (
              <button
                type="button"
                className="action-button"
                onClick={() => choose({ ...example, name: tr('量表分', 'ScaleScore') })}
              >
                {tr('Q1–Q4 测试规则', 'Try the Q1–Q4 rule')}
              </button>
            )}
          </div>
          {message && <p role="status">{message}</p>}
          {!!saved.length && (
            <StudySelect
              title={tr('已应用的量表', 'Applied scales')}
              value=""
              set={(name) => {
                const picked = saved.find((v) => v.name === name)
                if (picked) choose(picked)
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
          <div className="study-pair">
            {numberInput('minimum', tr('最低有效题数', 'Minimum valid items'))}
            <StudySelect<ScaleRule['aggregate']>
              title={tr('计分方式', 'Scoring method')}
              value={draft.aggregate}
              set={(aggregate) => patch({ aggregate })}
              choices={[
                ['mean', tr('有效题均分', 'Mean of valid items')],
                ['sum', tr('有效题合计', 'Sum of valid items')],
              ]}
            />
          </div>
          <label>
            {tr('额外缺失编码', 'Additional missing codes')}
            <input
              placeholder={tr('逗号分隔，如 -99', 'Comma-separated, e.g. -99')}
              value={codes}
              onChange={(e) => {
                editCodes(e.target.value)
                setAll(false)
              }}
            />
          </label>
          {draft.itemMissing !== undefined && (
            <label>
              <input type="checkbox" checked={keepCodes} onChange={(e) => keep(e.target.checked)} />{' '}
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
              {old ? tr('修订计分', 'Revise scoring') : tr('生成计分列', 'Create score columns')}
            </button>
          </div>
        </div>
      </section>
      <section className="study-content">
        <div className="study-title">
          <h2>{tr('逐行预览', 'Row preview')}</h2>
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
            '按筛选和插值前的作答计分，排除缺失编码。反向分 = 上界 + 下界 − 原分。越界行暂缓计分，直线作答和时长异常仅标记',
            'Scoring uses original responses before filtering and imputation, excluding missing codes. Reversed score = upper + lower − original. Out-of-range rows are held for review. Straightlining and unusual durations are flagged.',
          )}
        </p>
        {rule !== active ? (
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
            <dl className="study-counts">
              <Count name={tr('可计分', 'Scorable')} value={preview.valid} />
              <Count name={tr('含缺失', 'With missing values')} value={preview.missing} />
              <Count name={tr('越界待核查', 'Out of range')} value={preview.held} />
              <Count name={tr('作答提示', 'Flagged')} value={preview.flagged} />
            </dl>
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
                  '上次规则　{0}。修改列名可保留两个版本',
                  'Previous rule: {0}. Rename the column to keep both versions.',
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
                ...rule.items.map(
                  (n) => n + (rule.reverse.includes(n) ? tr(' · 反向', ' · Reversed') : ''),
                ),
              ]}
              row={(i) => {
                const row = rows?.[i] ?? {}
                const status = preview.evaluate(row)
                return [
                  String(subject ? (row[subject] ?? i + 1) : i + 1),
                  status.count,
                  numberCell(status.score),
                  status.notes.join(tr('，', ', ')) || '—',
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
