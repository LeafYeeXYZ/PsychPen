import { Eye, Timer } from 'lucide-react'
import type { TrialContrast } from 'psychpen/descriptive'
import { useCallback, useEffect, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useExperimentRequest } from '../../hooks/useExperimentRequest'
import { useText } from '../../hooks/useLanguage'
import type { ExperimentSettings } from '../../lib/study/experiment'
import {
  downloadTrials,
  previewExperiment,
  type ExperimentPreview,
} from '../../lib/study/experimentPreview'
import { suggestRole, uniqueRole } from '../../lib/study/fields'
import { Field, Form } from '../controls/Form'
import { Select } from '../controls/Select'
import {
  Choose,
  StudySelect,
  errorMessage,
  readNumber,
  ResetButton,
  useConfirmChange,
} from '../study/shared'
import { Activity } from '../widgets/Activity'
import { TrialPreview, type View } from './TrialPreview'

function defaults(saved?: ExperimentSettings) {
  const { dataCols, study } = useData.getState()
  const cols = dataCols.filter((c) => !c.derived)
  const roles = new Map(study?.fields?.map((f) => [f.name, f.role]))
  const id = uniqueRole(
    cols.map(({ name }) => ({ name, role: roles.get(name) ?? suggestRole(name) })),
    '被试 ID',
  )
  const times = cols.filter((c) => /^(RT|反应时|reaction[ _]?time)$/i.test(c.name))
  return {
    subject: saved?.subject ?? id,
    rt: saved?.rt ?? (times.length === 1 ? times[0].name : ''),
    conditions: saved?.conditions ?? [],
    practice: saved?.practice?.column ?? '',
    code: saved?.practice?.value ?? '1',
    outcome: saved?.outcome?.column ?? '',
    correct: saved?.outcome?.correct ?? '1',
    error: saved?.outcome?.error ?? '0',
    omission: saved?.outcome?.omission ?? '',
    minRT: String(saved?.minRT ?? ''),
    maxRT: String(saved?.maxRT ?? ''),
    trim: saved?.trim ?? ('' as const),
    sd: String(saved?.sd ?? 3),
    contrasts: saved?.contrasts ?? [],
  }
}

type Draft = ReturnType<typeof defaults>
function settings(draft: Draft): ExperimentSettings {
  const {
    subject,
    rt,
    conditions,
    practice,
    code,
    outcome,
    correct,
    error,
    omission,
    minRT,
    maxRT,
    trim,
    sd,
    contrasts,
  } = draft
  return {
    subject,
    rt,
    conditions,
    practice: practice ? { column: practice, value: code } : undefined,
    outcome: outcome
      ? { column: outcome, correct, error, omission: omission || undefined }
      : undefined,
    minRT: readNumber(minRT),
    maxRT: readNumber(maxRT),
    trim: trim || undefined,
    sd: trim ? Number(sd) : undefined,
    contrasts,
  }
}

function ExperimentForm({ initial, layout }: { initial?: ExperimentPreview; layout?: View }) {
  const tr = useText()
  const cols = useData((s) => s.dataCols).filter((c) => !c.derived)
  const count = useData((s) => s.dataRows.length)
  const prior = useData((s) => s.study?.recipe.steps.findLast((step) => step.kind === 'experiment'))
  const { ask, disabled, dialog } = useConfirmChange()
  const [draft, set] = useState(() => defaults(initial?.step))
  const [issue, warn] = useState('')
  const [preview, show] = useState(initial)
  const [view, select] = useState<View>(layout ?? 'long')
  const [busy, work] = useState(false)
  const task = useRef<AbortController | undefined>(undefined)
  const heading = useRef<HTMLHeadingElement>(null)
  const scrollToResult = useRef(true)
  const { conditions, practice, outcome, trim } = draft
  const reviewing = preview?.historical
  const reveal = useCallback(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'start' })
  }, [])
  useEffect(() => () => task.current?.abort(), [])
  useEffect(() => {
    if (preview && scrollToResult.current) reveal()
  }, [preview, reveal])
  function cancel() {
    task.current?.abort()
    work(false)
    warn('')
  }
  function patch(change: Partial<Draft>) {
    cancel()
    show(undefined)
    set({
      ...draft,
      ...change,
      contrasts:
        'conditions' in change || 'outcome' in change || 'practice' in change || 'code' in change
          ? []
          : draft.contrasts,
    })
  }
  function changeView(next: View) {
    warn('')
    select(next)
  }
  async function run(
    action: 'preview' | 'review' | 'download' | 'contrast',
    contrasts?: readonly TrialContrast[],
  ) {
    cancel()
    const controller = new AbortController()
    task.current = controller
    const { signal } = controller
    work(true)
    try {
      if (action === 'download' && preview) {
        await downloadTrials(preview, view, signal)
        return
      }
      const next = contrasts ? { ...draft, contrasts } : draft
      const result = await previewExperiment(
        action === 'review' ? undefined : settings(next),
        signal,
      )
      if (signal.aborted) return
      set(next)
      scrollToResult.current = action !== 'contrast'
      show(result)
      if (action === 'review' || !result.result.long.length) select('audit')
      else if (action === 'contrast') select('wide')
      else if (view === 'audit') select('long')
    } catch (e) {
      if (!signal.aborted) warn(errorMessage(e))
    } finally {
      if (!signal.aborted) work(false)
    }
  }
  const waiting = busy || disabled
  return (
    <div className="component-main study-page">
      <section className="component-form">
        <div className="panel-heading">
          <h1>
            <Timer size={17} aria-hidden />
            {tr('实验数据处理', 'Experiment data')}
          </h1>
        </div>
        <div className="study-form">
          <Choose
            title={tr('被试 ID', 'Subject ID')}
            cols={cols}
            value={draft.subject}
            set={(subject) => patch({ subject })}
          />
          <Choose
            title={tr('反应时', 'Reaction time')}
            cols={cols}
            value={draft.rt}
            set={(rt) => patch({ rt })}
          />
          <Form<{ conditions: string[] }>
            initialValues={{ conditions }}
            onValuesChange={patch}
            onFinish={() => void run('preview')}
          >
            <Field
              name="conditions"
              compact
              label={tr('条件或区组（可多选）', 'Conditions or blocks (optional)')}
            >
              <Select
                mode="multiple"
                placeholder={tr('仅按被试汇总', 'By participant only')}
                options={cols.map(({ name }) => ({
                  value: name,
                  label: name,
                  disabled:
                    !conditions.includes(name) &&
                    [draft.subject, draft.rt, practice, outcome].includes(name),
                }))}
              />
            </Field>
          </Form>
          <fieldset>
            <Choose
              title={tr('练习标记', 'Practice indicator')}
              cols={cols}
              value={practice}
              optional
              set={(v) => patch({ practice: v })}
            />
            {practice && (
              <label>
                {tr('练习编码', 'Practice code')}
                <input value={draft.code} onChange={(e) => patch({ code: e.target.value })} />
              </label>
            )}
          </fieldset>
          <fieldset>
            <Choose
              title={tr('反应结果', 'Response outcome')}
              cols={cols}
              value={outcome}
              optional
              set={(v) => patch({ outcome: v })}
            />
            {outcome && (
              <>
                <div className="study-pair">
                  <label>
                    {tr('正确', 'Correct')}
                    <input
                      value={draft.correct}
                      onChange={(e) => patch({ correct: e.target.value })}
                    />
                  </label>
                  <label>
                    {tr('错误', 'Error')}
                    <input value={draft.error} onChange={(e) => patch({ error: e.target.value })} />
                  </label>
                </div>
                <label>
                  {tr('遗漏（含缺失）', 'Omission (includes missing)')}
                  <input
                    placeholder={tr('仅缺失值', 'Missing only')}
                    value={draft.omission}
                    onChange={(e) => patch({ omission: e.target.value })}
                  />
                </label>
              </>
            )}
          </fieldset>
          <fieldset>
            <legend>{tr('反应时范围（沿用原单位）', 'RT range in original units')}</legend>
            <div className="study-pair">
              <label>
                {tr('下限', 'Minimum')}
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={draft.minRT}
                  placeholder="0"
                  onChange={(e) => patch({ minRT: e.target.value })}
                />
              </label>
              <label>
                {tr('上限', 'Maximum')}
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={draft.maxRT}
                  placeholder={tr('不限', 'No limit')}
                  onChange={(e) => patch({ maxRT: e.target.value })}
                />
              </label>
            </div>
          </fieldset>
          <StudySelect<Draft['trim']>
            title={tr('反应时异常值剔除', 'RT outlier exclusion')}
            value={trim}
            set={(v) => patch({ trim: v })}
            choices={[
              ['', tr('不剔除', 'None')],
              ['subject', tr('被试内', 'Within participant')],
              ['cell', tr('被试内各条件及区组', 'Within participant and condition/block')],
            ]}
          />
          {trim && (
            <label>
              {tr('偏离均值的标准差倍数', 'SDs from the mean')}
              <input
                type="number"
                min={0}
                step="any"
                value={draft.sd}
                onChange={(e) => patch({ sd: e.target.value })}
              />
            </label>
          )}
          {!preview && issue && (
            <div role="alert" className="field-error">
              {issue}
            </div>
          )}
          <div className="study-commit">
            {prior && <ResetButton ask={ask} />}
            {busy ? (
              <button type="button" className="action-button" onClick={cancel}>
                {tr('取消', 'Cancel')}
              </button>
            ) : (
              <button
                type="button"
                className="action-button primary"
                disabled={disabled}
                onClick={() => (preview && !reviewing ? reveal() : void run('preview'))}
              >
                <Eye size={15} aria-hidden />
                {preview && !reviewing ? tr('查看预览', 'View preview') : tr('预览', 'Preview')}
              </button>
            )}
          </div>
        </div>
      </section>
      <section className="study-content">
        <div className="study-title">
          <h2 ref={heading} tabIndex={-1} className="scroll-mt-5">
            {reviewing ? tr('上次汇总', 'Previous summary') : tr('试次汇总', 'Trial summary')}
          </h2>
          {prior && !reviewing ? (
            <button
              type="button"
              className="action-button"
              disabled={waiting}
              onClick={() => void run('review')}
            >
              {tr('复核上次汇总', 'Review previous summary')}
            </button>
          ) : (
            !reviewing && (
              <span>{tr('当前筛选保留 {0} 行', 'Rows after filtering: {0}', count)}</span>
            )
          )}
        </div>
        {!preview && (
          <>
            <p>
              {tr(
                '按被试及所选条件、区组汇总试次，使用筛选后、插值前的记录。指定反应结果后，仅正确试次参与反应时汇总。',
                'Summarize filtered trials by participant and any conditions or blocks using values before imputation. With an outcome column, only correct responses contribute to RTs.',
              )}
            </p>
            <p>
              {tr(
                '预览后可核查排除原因、计算条件差值。宽表每位被试一行，适用于重复测量方差分析。',
                'Preview to review exclusions and calculate condition differences. The wide table gives one row per participant for repeated-measures ANOVA.',
              )}
            </p>
          </>
        )}
        {busy && <Activity variant="inline" label={tr('正在处理', 'Processing')} />}
        {preview && issue && (
          <p role="alert" className="sheet-warning">
            {issue}
          </p>
        )}
        {preview && (
          <TrialPreview
            preview={preview}
            view={view}
            select={changeView}
            update={(contrasts) => void run('contrast', contrasts)}
            busy={waiting}
            download={() => void run('download')}
          />
        )}
      </section>
      {dialog}
    </div>
  )
}

export function Experiment() {
  const { sequence, request } = useExperimentRequest()
  return <ExperimentForm key={sequence} initial={request?.preview} layout={request?.layout} />
}
