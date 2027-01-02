import { Download, Plus, Trash2 } from 'lucide-react'
import type { TrialContrast, TrialMetric } from 'psychpen/descriptive'
import { useMemo, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import {
  differenceName,
  levelName,
  metricLabels,
  metrics,
  trialLabels,
  type Layout,
  type TrialReason,
  type TrialStep,
} from '../../lib/study/experiment'
import {
  trialTable,
  experimentSummary,
  type ExperimentPreview,
} from '../../lib/study/experimentPreview'
import { displayValue } from '../../lib/utils'
import { Grid } from '../grid/Grid'
import { Count, StudySelect, errorMessage, useConfirmChange } from '../study/shared'

export type View = Layout | 'audit'

function ReviewSettings({ step }: { step: TrialStep }) {
  const tr = useText()
  const { subject, conditions, rt, practice, outcome, minRT, maxRT, trim, sd, filter } = step
  return (
    <details>
      <summary>{tr('汇总时的设置', 'Settings used for this summary')}</summary>
      <p>
        {tr(
          '被试及条件为 {0}。',
          'Participant and conditions: {0}. ',
          [subject, ...(conditions ?? [])].join(' · '),
        )}
        {tr('{0} 范围为 {1} 至 {2}。', '{0} range: {1} to {2}. ', rt, minRT ?? 0, maxRT ?? '∞')}
        {trim &&
          tr(
            '{0}剔除超过 {1} 个标准差的反应时。',
            'Exclude RTs beyond {1} SDs {0}.',
            trim === 'subject'
              ? tr('被试内', 'within each participant')
              : tr('被试内各条件及区组', 'within each participant and condition/block'),
            sd ?? 3,
          )}
      </p>
      {practice && (
        <p>{tr('练习为 {0} = {1}', 'Practice: {0} = {1}', practice.column, practice.value)}</p>
      )}
      {outcome && (
        <p>
          {tr(
            '{0} 正确 {1}，错误 {2}，遗漏 {3}。',
            '{0}: correct {1}, error {2}, omission {3}.',
            outcome.column,
            outcome.correct,
            outcome.error,
            outcome.omission
              ? tr('{0} 或缺失', '{0} or missing', outcome.omission)
              : tr('缺失', 'missing'),
          )}
        </p>
      )}
      {filter && <p>{tr('筛选条件为 {0}', 'Filter: {0}', filter)}</p>}
    </details>
  )
}

function Differences({
  preview,
  disabled,
  update,
}: {
  preview: ExperimentPreview
  disabled: boolean
  update: (contrasts: readonly TrialContrast[]) => void
}) {
  const tr = useText()
  const { levels } = preview.result
  const { contrasts = [], outcome, conditions } = preview.step
  const [metric, measure] = useState<TrialMetric>('mean')
  const [left, first] = useState(0)
  const [right, second] = useState(1)
  const labels = metricLabels(tr)
  const choices = levels.map((l, i): [number, string] => [i, levelName(l)])
  const next = { left: levels[left], right: levels[right], metric }
  const exists = contrasts.some(
    (c) =>
      c.metric === metric &&
      JSON.stringify(c.left) === JSON.stringify(next.left) &&
      JSON.stringify(c.right) === JSON.stringify(next.right),
  )
  return (
    <details>
      <summary>
        {tr('条件差值（干扰、启动等）', 'Condition differences (interference, priming)')}
      </summary>
      <p>
        {tr(
          '差值按 A − B 计算，条件顺序为 {0}。',
          'Difference = A − B. Condition order is {0}.',
          conditions?.join(' · '),
        )}
      </p>
      <div className="my-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] items-end gap-2">
        <StudySelect
          title={tr('指标', 'Measure')}
          value={metric}
          set={measure}
          choices={metrics(!!outcome).map((k) => [k, labels[k]])}
        />
        <StudySelect
          title={tr('条件 A', 'Condition A')}
          value={left}
          set={first}
          choices={choices}
          search
        />
        <StudySelect
          title={tr('条件 B', 'Condition B')}
          value={right}
          set={second}
          choices={choices}
          search
        />
        <button
          type="button"
          className="action-button"
          disabled={disabled || left === right || exists}
          onClick={() => update([...contrasts, next])}
        >
          <Plus size={14} aria-hidden />
          {tr('添加到宽表', 'Add to wide table')}
        </button>
      </div>
      {contrasts.map((c, i) => (
        <div key={i} className="flex items-center justify-between gap-2">
          <span className="wrap-anywhere">{differenceName(c, tr)}</span>
          <button
            type="button"
            className="action-button field-icon"
            disabled={disabled}
            aria-label={tr('移除 {0}', 'Remove {0}', differenceName(c, tr))}
            onClick={() => update(contrasts.filter((_, j) => i !== j))}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
    </details>
  )
}

function TrialGrid({
  table,
  label,
  firstMeasure,
}: {
  table: ReturnType<typeof trialTable>
  label: string
  firstMeasure: number
}) {
  const rows = useMemo(() => Array.from({ length: table.total }, (_, i) => i), [table.total])
  const columns = useMemo(
    () =>
      table.head.map((name, j) => ({
        field: name,
        headerName: name,
        pinned: j === 0,
        minWidth: j === 0 ? 92 : Math.max(120, Math.min(name.length * 13 + 42, 300)),
        value: (i: number) => {
          const value = table.cell(i, j)
          return j >= firstMeasure && typeof value === 'number' && !Number.isInteger(value)
            ? String(Number(value.toPrecision(6)))
            : displayValue(value)
        },
      })),
    [table, firstMeasure],
  )
  return (
    <div style={{ height: 'min(52dvh,' + (42 + 35 * table.total) + 'px)' }}>
      <Grid rows={rows} columns={columns} label={label} />
    </div>
  )
}
export function TrialPreview({
  preview,
  view,
  select,
  update,
  busy,
  download,
}: {
  preview: ExperimentPreview
  view: View
  select: (view: View) => void
  update: (contrasts: readonly TrialContrast[]) => void
  busy: boolean
  download: () => void
}) {
  const tr = useText()
  const { dialog, ask, disabled } = useConfirmChange()
  const { result, counts, step, historical } = preview
  const names = {
    long: tr('长表', 'Long'),
    wide: tr('宽表', 'Wide'),
    audit: tr('试次核查', 'Trial review'),
  }
  const apply =
    view === 'wide' ? tr('使用宽表分析', 'Use wide table') : tr('使用长表分析', 'Use long table')
  const labels = trialLabels(tr)
  const excluded = Object.keys(labels)
    .filter((k): k is TrialReason => Object.hasOwn(counts, k))
    .filter((k) => k !== 'valid' && counts[k])
  const locked = busy || disabled
  const { table, error } = useMemo(() => {
    try {
      return { table: trialTable(preview, view, tr) }
    } catch (e) {
      return { error: errorMessage(e) }
    }
  }, [preview, view, tr])
  return (
    <>
      <dl className="study-counts">
        <Count name={tr('被试', 'Participants')} value={result.wide.length} />
        <Count name={tr('试次总数', 'All trials')} value={preview.reasons.length} />
        <Count name={tr('有效反应时', 'Valid RTs')} value={counts.valid ?? 0} />
        <Count name={tr('排除', 'Excluded')} value={preview.reasons.length - (counts.valid ?? 0)} />
      </dl>
      {!!excluded.length && (
        <p>{excluded.map((k) => tr('{0} {1}', '{0} {1}', labels[k], counts[k])).join(' · ')}</p>
      )}
      {step.outcome && (
        <p>
          {tr(
            '正确率、错误率和遗漏率以分组信息完整的非练习试次为分母，不受反应时剔除影响。',
            'Rates use non-practice trials with complete grouping data, including trials excluded from RT summaries.',
          )}
        </p>
      )}
      {historical && <ReviewSettings step={step} />}
      {!historical && result.levels.length > 1 && (
        <Differences preview={preview} disabled={locked} update={update} />
      )}
      <div className="study-options">
        <div className="panel-options" role="group" aria-label={tr('预览表格', 'Preview table')}>
          {(['long', 'wide', 'audit'] as const).map((key) => (
            <button
              key={key}
              type="button"
              disabled={locked}
              aria-pressed={key === view}
              onClick={() => select(key)}
            >
              {names[key]}
            </button>
          ))}
        </div>
        {table && (
          <span>
            {tr('{0} 行 × {1} 列', '{0} rows × {1} columns', table.total, table.head.length)}
          </span>
        )}
      </div>
      {view === 'audit' && (
        <p>
          {tr(
            '列出筛选前的记录，每个试次显示首个排除原因。',
            'Rows before filtering, with the first exclusion reason per trial.',
          )}
        </p>
      )}
      {view === 'long' && !!step.contrasts?.length && (
        <p>
          {tr(
            '条件差值仅保存在宽表中。',
            'Condition differences are only included in the wide table.',
          )}
        </p>
      )}
      {error && (
        <p className="sheet-warning" role="alert">
          {error}
        </p>
      )}
      {table &&
        (table.total ? (
          <>
            <div className="study-options">
              {view !== 'audit' && !historical && (
                <button
                  type="button"
                  className="action-button primary"
                  disabled={locked}
                  onClick={() =>
                    ask({
                      label: apply,
                      body: <p>{experimentSummary(preview, view)}</p>,
                      action: () => useData.getState().applyExperiment(preview, view),
                    })
                  }
                >
                  {apply}
                </button>
              )}
              <button type="button" className="action-button" disabled={locked} onClick={download}>
                <Download size={15} aria-hidden />
                {tr('导出 XLSX', 'Export XLSX')}
              </button>
            </div>
            <TrialGrid
              key={view}
              table={table}
              label={names[view]}
              firstMeasure={
                view === 'audit'
                  ? table.head.length
                  : view === 'wide'
                    ? 1
                    : 1 + (step.conditions?.length ?? 0)
              }
            />
          </>
        ) : (
          <p>
            {tr('没有可汇总的试次，请查看试次核查。', 'No trials available. See Trial review.')}
          </p>
        ))}
      {dialog}
    </>
  )
}
