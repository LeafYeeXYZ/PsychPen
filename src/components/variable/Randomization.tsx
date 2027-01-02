import { Check, Download, Eye, Shuffle } from 'lucide-react'
import type { RandomPlan } from 'psychpen/sheet'
import { useCallback, useEffect, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import type { RandomSettings, RandomStep } from '../../lib/study/randomization'
import {
  downloadDraws,
  previewRandom,
  randomSummary,
  type RandomPreview,
} from '../../lib/study/randomPreview'
import { dateSeed } from '../../lib/utils'
import type { Variable } from '../../types'
import {
  Choose,
  Count,
  errorMessage,
  ResultGrid,
  StudySelect,
  useConfirmChange,
} from '../study/shared'
import { Activity } from '../widgets/Activity'

import '../../styles/randomization.css'

function unused(base: string, columns: Variable[]) {
  const names = new Set(columns.map((c) => c.name))
  let name = base
  for (let i = 2; names.has(name); i++) name = base + '_' + i
  return name
}

function edit(n: number, saved?: RandomStep, name?: string) {
  const plan = saved?.plan
  return {
    sample: !plan || plan.kind === 'sample',
    size: String(plan?.kind === 'sample' ? plan.size : Math.min(10, n)),
    replacement: plan?.kind === 'sample' && plan.replacement,
    kind: !plan || plan.kind === 'sample' ? ('equal' as const) : plan.kind,
    groups: String(plan?.kind === 'equal' ? plan.groups : 2),
    counts: plan?.kind === 'counts' ? plan.values.join(', ') : '',
    ratios: plan?.kind === 'ratios' ? plan.values.join(' : ') : '1 : 1',
    id: saved?.id ?? '',
    stratum: saved?.stratum ?? '',
    seed: String(saved?.seed ?? dateSeed()),
    name,
  }
}
type Draft = ReturnType<typeof edit>

function settings(draft: Draft, name: string): RandomSettings {
  const { sample, kind, id, stratum, seed, size, groups, replacement } = draft
  const plan: RandomPlan = sample
    ? { kind: 'sample', size: Number(size), replacement }
    : kind === 'equal'
      ? { kind, groups: Number(groups) }
      : { kind, values: draft[kind].split(/[,，:：、]/).map((v) => Number(v.trim())) }
  return {
    name,
    id: id || undefined,
    stratum: stratum || undefined,
    seed: seed ? Number(seed) : NaN,
    plan,
  }
}

function Allocation({ preview }: { preview: RandomPreview }) {
  const tr = useText()
  const data = useData((s) => s.data)
  const { step, allocation, eligible, filtered, missing, distinct } = preview
  const { id, stratum, plan } = step
  const { totals, values, draws, strata } = allocation
  const sample = plan.kind === 'sample'
  const rows = sample ? draws : values.flatMap((v, i) => (v === undefined ? [] : [i]))
  return (
    <>
      <dl className="study-counts">
        <Count name={tr('筛除', 'Filtered out')} value={filtered} />
        <Count name={tr('分层缺失', 'Missing stratum')} value={missing} />
        <Count name={tr('有效行', 'Eligible')} value={eligible} />
        {sample ? (
          <Count name={tr('入样行数', 'Unique rows drawn')} value={distinct} />
        ) : (
          <Count name={tr('组数', 'Groups')} value={totals.length} />
        )}
      </dl>
      {(stratum || !sample) && (
        <ResultGrid
          head={[
            stratum || tr('范围', 'Scope'),
            'n',
            ...(sample
              ? [tr('抽取次数', 'Draws')]
              : totals.map((_, i) => tr('第 {0} 组', 'Group {0}', i + 1))),
          ]}
          total={stratum ? strata.length + 1 : 1}
          row={(i) => {
            if (!i) return [tr('合计', 'Total'), eligible, ...totals]
            const s = strata[i - 1]
            return [s.level, s.size, ...s.totals]
          }}
        />
      )}
      <h3>{sample ? tr('抽取顺序', 'Draw order') : tr('分组明细', 'Assignments')}</h3>
      <ResultGrid
        head={[
          ...(sample ? [tr('次序', 'Draw')] : []),
          tr('筛选前行号', 'Original row'),
          ...(id ? [id] : []),
          ...(stratum ? [stratum] : []),
          step.name,
        ]}
        total={rows.length}
        row={(i) => {
          const index = rows[i]
          const row = data?.[index]
          return [
            ...(sample ? [i + 1] : []),
            index + 1,
            ...(id ? [row?.[id]] : []),
            ...(stratum ? [row?.[stratum]] : []),
            values[index],
          ]
        }}
      />
    </>
  )
}

export function Randomization() {
  const tr = useText()
  const cols = useData((s) => s.dataCols)
  const n = useData((s) => s.dataRows.length)
  const steps = useData((s) => s.study?.recipe.steps)
  const sources = cols.filter((c) => !c.derived)
  const history = steps?.filter((s) => s.kind === 'random') ?? []
  const { ask, disabled, dialog } = useConfirmChange()
  const [draft, set] = useState(() => edit(n))
  const [selected, select] = useState(-1)
  const [issue, warn] = useState('')
  const [preview, show] = useState<RandomPreview>()
  const [busy, work] = useState(false)
  const task = useRef<AbortController | undefined>(undefined)
  const heading = useRef<HTMLHeadingElement>(null)
  const { sample, kind, stratum, id } = draft
  const name =
    draft.name ?? unused(sample ? tr('抽中次数', 'DrawCount') : tr('随机组别', 'Group'), cols)
  const apply = sample ? tr('生成次数列', 'Add draw counts') : tr('生成组别列', 'Add group column')
  useEffect(() => () => task.current?.abort(), [])
  const reveal = useCallback(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'start' })
  }, [])
  useEffect(() => {
    if (preview) reveal()
  }, [preview, reveal])

  function patch(change: Partial<Draft>) {
    task.current?.abort()
    work(false)
    show(undefined)
    warn('')
    select(-1)
    set({ ...draft, ...change })
  }
  function reuse(index: number) {
    const step = history[index]
    if (!step) return patch(edit(n))
    if ([step.stratum, step.id].some((key) => key && !sources.some((c) => c.name === key))) {
      patch({})
      warn(tr('当前表缺少该方案使用的变量', 'The current table lacks a column used by this plan.'))
      return
    }
    patch(edit(n, step, unused(step.name, cols)))
    select(index)
  }
  async function run(download?: RandomPreview) {
    task.current?.abort()
    const controller = new AbortController()
    task.current = controller
    const { signal } = controller
    work(true)
    warn('')
    try {
      if (download) await downloadDraws(download, signal)
      else {
        const result = await previewRandom(settings(draft, name), signal)
        if (!signal.aborted) {
          set({ ...draft, name: result.step.name })
          show(result)
        }
      }
    } catch (e) {
      if (!signal.aborted) warn(errorMessage(e))
    } finally {
      if (!signal.aborted) work(false)
    }
  }
  return (
    <div className="component-main study-page">
      <section className="component-form">
        <div className="panel-heading">
          <h1>
            <Shuffle size={17} aria-hidden />
            {tr('随机抽样与分组', 'Sampling & assignment')}
          </h1>
        </div>
        <div className="study-form">
          {history.length > 0 && (
            <StudySelect
              title={tr('复用方案 · 使用当前筛选', 'Reuse plan with current filter')}
              value={selected}
              set={reuse}
              choices={[
                [-1, tr('新方案', 'New plan')],
                ...history.map((step, i): [number, string] => [
                  i,
                  tr('{0} · 种子 {1}', '{0} · Seed {1}', step.name, step.seed),
                ]),
              ]}
            />
          )}
          <div className="panel-options" role="group" aria-label={tr('操作', 'Operation')}>
            <button
              type="button"
              aria-pressed={sample}
              onClick={() => !sample && patch({ sample: true, name: undefined })}
            >
              {tr('随机抽样', 'Sampling')}
            </button>
            <button
              type="button"
              aria-pressed={!sample}
              onClick={() => sample && patch({ sample: false, name: undefined })}
            >
              {tr('随机分组', 'Assignment')}
            </button>
          </div>
          {sample ? (
            <>
              <label>
                {tr('抽取次数', 'Number of draws')}
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  value={draft.size}
                  onChange={(e) => patch({ size: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={draft.replacement}
                  onChange={(e) => patch({ replacement: e.target.checked })}
                />
                {tr('有放回抽样', 'Sample with replacement')}
              </label>
            </>
          ) : (
            <>
              <StudySelect<Draft['kind']>
                title={tr('分配方式', 'Allocation')}
                value={kind}
                set={(v) => patch({ kind: v })}
                choices={[
                  ['equal', tr('等人数', 'Equal sizes')],
                  ['counts', tr('指定人数', 'Exact sizes')],
                  ['ratios', tr('指定比例', 'Ratios')],
                ]}
              />
              {kind === 'equal' ? (
                <label>
                  {tr('组数', 'Number of groups')}
                  <input
                    type="number"
                    min={2}
                    max={100}
                    value={draft.groups}
                    onChange={(e) => patch({ groups: e.target.value })}
                  />
                </label>
              ) : (
                <label>
                  {kind === 'counts'
                    ? tr('各组人数 · 逗号分隔', 'Group sizes, comma-separated')
                    : tr('各组比例 · 冒号分隔', 'Group ratios, colon-separated')}
                  <input value={draft[kind]} onChange={(e) => patch({ [kind]: e.target.value })} />
                </label>
              )}
            </>
          )}
          <Choose
            title={tr('分层变量', 'Stratify by')}
            cols={sources}
            optional
            value={stratum}
            set={(v) => patch({ stratum: v })}
          />
          <Choose
            title={tr('核对唯一 ID', 'Check unique IDs')}
            cols={sources}
            optional
            value={id}
            set={(v) => patch({ id: v })}
          />
          <div className="study-pair">
            <label>
              {tr('随机种子', 'Seed')}
              <input
                type="number"
                min={0}
                max={2147483647}
                value={draft.seed}
                onChange={(e) => patch({ seed: e.target.value })}
              />
            </label>
            <label>
              {tr('新列名', 'New column')}
              <input value={name} onChange={(e) => patch({ name: e.target.value })} />
            </label>
          </div>
          {issue && !preview && (
            <div role="alert" className="field-error">
              {issue}
            </div>
          )}
          <div className="study-commit">
            <button
              type="button"
              className={preview ? 'action-button' : 'action-button primary'}
              disabled={disabled || busy}
              onClick={() => (preview ? reveal() : void run())}
            >
              {busy && !preview ? (
                <Activity variant="inline" label={tr('正在预览', 'Previewing')} />
              ) : (
                <>
                  <Eye size={15} aria-hidden />
                  {preview ? tr('查看预览', 'View preview') : tr('预览', 'Preview')}
                </>
              )}
            </button>
          </div>
        </div>
      </section>
      <section className="study-content random-preview">
        <div className="study-title">
          <h2 ref={heading} tabIndex={-1} className="scroll-mt-5">
            {sample ? tr('抽样预览', 'Sample preview') : tr('分组预览', 'Assignment preview')}
          </h2>
          <span>{tr('当前筛选保留 {0} 行', 'Rows after filtering: {0}', n)}</span>
        </div>
        <p>
          {sample
            ? tr(
                '新列记录每行抽中的总次数，未抽中记为 0。',
                'The new column counts draws per row, including zero for rows never drawn. ',
              )
            : kind === 'equal'
              ? tr(
                  '组号从 1 开始。无法均分时，随机决定哪些组多分一人。',
                  'Groups start at 1. Extra rows go to randomly selected groups. ',
                )
              : kind === 'counts'
                ? tr(
                    '按组号从 1 开始指定人数，合计须等于有效行数。',
                    'Enter sizes in order from group 1. Their sum must match the eligible row count. ',
                  )
                : tr(
                    '按组号从 1 开始指定正权重。各组至少分得一人。',
                    'Enter positive weights in order from group 1. Each group must receive at least one row. ',
                  )}
          {tr('保留原表，排除行留空。', 'Excluded rows stay in the table with a blank entry.')}
        </p>
        {!preview && stratum && (
          <p>
            {sample &&
              tr('各层按人数比例分配抽取次数。', 'Draws are proportional to stratum sizes. ')}
            {tr(
              '按插值前的值分层，排除分层缺失的行。',
              'Strata use recorded values before imputation. Missing strata are excluded.',
            )}
          </p>
        )}
        {!preview && id && (
          <p>
            {tr(
              '有效行的 ID 在插值前须唯一且非空。',
              'Eligible rows need unique, nonempty IDs before imputation.',
            )}
          </p>
        )}
        {preview && (
          <>
            <div className="study-options">
              <button
                type="button"
                className="action-button primary"
                disabled={disabled || busy}
                onClick={() =>
                  ask({
                    label: apply,
                    body: <p className="whitespace-pre-line">{randomSummary(preview)}</p>,
                    action: () => useData.getState().applyRandom(preview),
                  })
                }
              >
                <Check size={15} aria-hidden />
                {apply}
              </button>
              {sample && (
                <button
                  type="button"
                  className="action-button"
                  disabled={disabled || busy}
                  onClick={() => void run(preview)}
                >
                  {busy ? (
                    <Activity variant="inline" label={tr('正在导出', 'Exporting')} />
                  ) : (
                    <>
                      <Download size={15} aria-hidden />
                      {tr('导出样本 XLSX', 'Export XLSX')}
                    </>
                  )}
                </button>
              )}
            </div>
            {issue && (
              <p role="alert" className="sheet-warning">
                {issue}
              </p>
            )}
            {sample && (
              <p>
                {tr(
                  '样本按抽取顺序导出处理后的全部列，保留重复行。',
                  'The sample includes all processed columns in draw order, including repeated rows.',
                )}
              </p>
            )}
            <Allocation preview={preview} />
          </>
        )}
      </section>
      {dialog}
    </div>
  )
}
