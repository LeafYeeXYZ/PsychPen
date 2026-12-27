import { Calculator, Download, Upload, ArrowRight } from 'lucide-react'
import { useRef, useState, useMemo, useDeferredValue } from 'react'

import { useData } from '../../hooks/useData'
import { useNav, VARIABLE_SUB_PAGES_LABELS as pages } from '../../hooks/useNav'
import { downloadFile } from '../../lib/download'
import { scaleSchema } from '../../lib/records/transfer'
import { suggestRole, uniqueRole } from '../../lib/study/fields'
import { captureRule, describeRule, scorer, type ScaleRule } from '../../lib/study/score'
import type { DataRow, Variable } from '../../types'
import { Activity } from '../widgets/Activity'
import {
  Choose,
  Count,
  ResultGrid,
  errorMessage,
  readNumber,
  useConfirmChange,
  words,
} from './shared'

const example: ScaleRule = {
  name: '量表分',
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
    name: '量表分',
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
      if (status.notes.some((n) => n.includes('直线') || n.includes('时长'))) flagged++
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
  const [codes, editCodes] = useState(() => draft.missing.join('，'))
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
    editCodes(v.missing.join('，'))
    keep(v.itemMissing !== undefined)
    find('')
  }
  const active = useMemo(() => {
    const current = { ...draft, missing: words(codes) }
    if (!keepCodes) return captureRule(current, cols)
    const relevant = new Set([...current.items, current.duration])
    return { ...current, itemMissing: current.itemMissing?.filter((c) => relevant.has(c.name)) }
  }, [codes, cols, draft, keepCodes])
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
      if (source.size > 1024 * 1024) throw new Error('计分模板不能超过 1 MiB')
      const parsed: unknown = JSON.parse(await source.text())
      const result = scaleSchema.safeParse(parsed)
      if (!result.success) throw new Error('计分模板格式或版本不兼容')
      scorer(cols, result.data)
      choose(result.data)
      inform('已载入模板，请核对题目和缺失规则后再计分')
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
      inform('模板超出格式或大小限制')
      return
    }
    downloadFile(new Blob([text], { type: 'application/json' }), 'PsychPen-量表计分模板.json')
  }
  function apply() {
    ask({
      label: old ? '修订计分' : '生成计分列',
      body: (
        <>
          <p>{describeRule(rule, true)}</p>
          <p>
            生成得分、{rule.items.length} 列统一方向的题目和核查说明，共 {preview?.valid}{' '}
            行可计分。原始题目保留
          </p>
          {old && (
            <p>
              将替换同名量表上一次的计分规则，并重算后续处理。历史报告仍可回看。若要并排保留两套得分，请取消并修改列名
            </p>
          )}
          {!!mismatch.length && (
            <p className="sheet-warning">量程与部分登记设置不同，本次使用表单中指定的上下界</p>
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
            量表计分
          </h1>
          <span>全部 {rows?.length} 行</span>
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
                <Activity variant="inline" label="读取模板" />
              ) : (
                <>
                  <Upload size={14} />
                  载入模板
                </>
              )}
            </button>
            <button type="button" className="action-button" disabled={!ready} onClick={save}>
              <Download size={14} />
              保存模板
            </button>
            {example.items.every((n) => cols.some((c) => c.name === n)) && (
              <button type="button" className="action-button" onClick={() => choose(example)}>
                Q1–Q4 测试规则
              </button>
            )}
          </div>
          {message && <p role="status">{message}</p>}
          {!!saved.length && (
            <label>
              已应用的量表
              <select
                value=""
                onChange={(e) => {
                  const picked = saved.find((v) => v.name === e.target.value)
                  if (picked) choose(picked)
                }}
              >
                <option value="">选择已有规则</option>
                {saved.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} · 至少 {s.minimum} 题
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            计分列名
            <input value={draft.name} onChange={(e) => patch({ name: e.target.value })} />
          </label>
          <fieldset>
            <legend>题目与方向 · 已选 {draft.items.length} 题</legend>
            <input
              value={query}
              type="search"
              placeholder="查找源题"
              aria-label="查找源题"
              onChange={(e) => find(e.target.value)}
            />
            <div className="item-pick">
              {matching.slice(0, 100).map((c) => (
                <div key={c.name}>
                  <label>
                    <input
                      type="checkbox"
                      aria-label={'选择题目 ' + c.name}
                      checked={draft.items.includes(c.name)}
                      onChange={() => changeItem(c.name)}
                    />{' '}
                    {c.name}
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      aria-label={'反向题 ' + c.name}
                      disabled={!draft.items.includes(c.name) || c.reversed}
                      checked={draft.reverse.includes(c.name)}
                      onChange={() => patch({ reverse: toggle(draft.reverse, c.name) })}
                    />
                    {c.reversed ? '已反向' : '反向'}
                  </label>
                </div>
              ))}
              {matching.length > 100 && <p>展示前 100 列，请搜索其余列</p>}
            </div>
          </fieldset>
          <div className="study-pair">
            {numberInput('lower', '量程下界')}
            {numberInput('upper', '量程上界')}
          </div>
          <div className="study-pair">
            {numberInput('minimum', '最低有效题数')}
            <label>
              计分方式
              <select
                value={draft.aggregate}
                onChange={(e) => patch({ aggregate: e.target.value === 'mean' ? 'mean' : 'sum' })}
              >
                <option value="mean">有效题均分</option>
                <option value="sum">有效题合计</option>
              </select>
            </label>
          </div>
          <label>
            额外缺失编码
            <input
              placeholder="逗号分隔，如 -99"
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
              沿用原规则的逐题缺失设置{draft.itemMissing.length ? '' : '（未设置）'}
            </label>
          )}
          <details>
            <summary>作答时长核查</summary>
            <Choose
              title="时长变量"
              value={draft.duration ?? ''}
              cols={cols.filter((c) => !c.derived && !c.scored)}
              optional
              set={(v) => patch({ duration: v || undefined })}
            />
            {draft.duration && (
              <div className="study-pair">
                {(['minTime', 'maxTime'] as const).map((k) => (
                  <label key={k}>
                    {k === 'minTime' ? '最短' : '最长'}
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
              {old ? '修订计分' : '生成计分列'}
            </button>
          </div>
        </div>
      </section>
      <section className="study-content">
        <div className="study-title">
          <h2>逐行预览</h2>
          <button
            type="button"
            className="action-button"
            onClick={() => useNav.getState().setVariableViewSubPage(pages.WAVES)}
          >
            追踪核查 <ArrowRight size={14} />
          </button>
        </div>
        <p>
          使用筛选前原始作答，先排除缺失编码，不使用插值。反向分 = 上界 + 下界 −
          原分。越界行暂缓计分，直线作答和时长提示不删人
        </p>
        {rule !== active ? (
          <Activity label="正在预览计分" />
        ) : !preview ? (
          <button type="button" className="action-button" onClick={() => setAll(true)}>
            核对全部行
          </button>
        ) : !preview.evaluate ? (
          <p className="sheet-warning" role="status">
            {preview.error}
          </p>
        ) : (
          <>
            <dl className="study-counts">
              <Count name="可计分" value={preview.valid} />
              <Count name="含缺失" value={preview.missing} />
              <Count name="越界待核查" value={preview.held} />
              <Count name="作答提示" value={preview.flagged} />
            </dl>
            <p>{describeRule(rule)}</p>
            {!!rule.itemMissing?.length && (
              <details>
                <summary>逐题缺失设置</summary>
                {rule.itemMissing.map((c) => (
                  <p key={c.name}>
                    {c.name}　{c.missingValues?.join('、')} {c.missingRange?.join(' 至 ')}
                  </p>
                ))}
              </details>
            )}
            {!!mismatch.length && (
              <p role="alert" className="sheet-warning">
                {mismatch.map((c) => c.name).join('、')} 的登记量程不同，请确认是否适用
              </p>
            )}
            {old && <p>上次规则　{describeRule(old)}。修改列名可保留两个版本</p>}
            <ResultGrid
              total={rows?.length ?? 0}
              head={[
                '源记录',
                '有效题',
                '得分',
                '核查说明',
                ...rule.items.map((n) => n + (rule.reverse.includes(n) ? ' · 反向' : '')),
              ]}
              row={(i) => {
                const row = rows?.[i] ?? {}
                const status = preview.evaluate(row)
                return [
                  String(subject ? (row[subject] ?? i + 1) : i + 1),
                  status.count,
                  numberCell(status.score),
                  status.notes.join('，') || '—',
                  ...rule.items.map((n, k) => {
                    const raw = row[n] ?? '空白',
                      value = numberCell(status.values[k])
                    return status.values[k] === undefined || rule.reverse.includes(n)
                      ? String(raw) + ' → ' + value
                      : value
                  }),
                ]
              }}
            />
            <p>
              信度和项目分析请选生成的题目列，回归可选计分列。核查说明可以用于筛选，筛选前请逐行判断
            </p>
          </>
        )}
      </section>
      {dialog}
    </div>
  )
}
