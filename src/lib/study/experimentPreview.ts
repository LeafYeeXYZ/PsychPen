import { useData } from '../../hooks/useData'
import type { DataRow } from '../../types'
import { sourceRows } from '../calculates/sourceRows'
import { runWorker } from '../calculates/task'
import { getLanguage, tx, type Translate } from '../locale'
import { downloadSheet } from '../sheet/load'
import {
  aggregateTable,
  materialize,
  trialLabels,
  uniqueNames,
  type TrialStep,
  type TrialReview,
  type ExperimentSettings,
  type Layout,
} from './experiment'
import { runExperiment, type ExperimentJob } from './experimentJob'

export interface ExperimentPreview extends TrialReview {
  step: TrialStep
  revision: number
  data: DataRow[]
  names: string[]
  historical: boolean
}

function checkRevision(revision: number) {
  if (revision !== useData.getState().revision)
    throw new Error(tx('数据已变更，请重新预览', 'The data changed. Refresh the preview.'))
}

export async function previewExperiment(
  settings: ExperimentSettings | undefined,
  signal: AbortSignal,
): Promise<ExperimentPreview> {
  signal.throwIfAborted()
  const { data, study, revision, dataCols, dataRows, unfiltered, base } = useData.getState()
  if (!study || !data) throw new Error(tx('数据为空', 'No data'))
  const { recipe } = study
  let job: ExperimentJob
  if (settings) {
    const step: TrialStep = {
      ...structuredClone(settings),
      kind: 'experiment',
      filter: recipe.filter,
      seed: recipe.seed,
      english: getLanguage() === 'en',
    }
    const positions = dataRows.length === data.length ? undefined : sourceRows(dataRows, unfiltered)
    if (!positions && dataRows.length !== data.length)
      throw new Error(
        tx('无法对应原行号，请重新应用筛选', 'Reapply the filter to recover original row numbers.'),
      )
    job = { data, columns: dataCols.filter((c) => !c.derived), step, positions }
  } else {
    const index = recipe.steps.findLastIndex((s) => s.kind === 'experiment')
    const step = recipe.steps[index]
    if (step?.kind !== 'experiment' || !base)
      throw new Error(tx('没有可复核的汇总', 'No previous summary to review.'))
    job = { data: base, step, prior: { ...recipe, steps: recipe.steps.slice(0, index) } }
  }
  const review =
    typeof Worker === 'undefined'
      ? runExperiment(job)
      : await runWorker<ReturnType<typeof runExperiment>>(
          () =>
            new Worker(new URL('./experiment.worker.ts', import.meta.url), {
              type: 'module',
              name: 'psychpen-' + getLanguage(),
            }),
          job,
          signal,
        )
  signal.throwIfAborted()
  checkRevision(revision)
  const { history } = review
  return {
    result: review.result,
    reasons: review.reasons,
    counts: review.counts,
    revision,
    step: job.step,
    historical: !!history,
    data: history?.data ?? data,
    names: history?.names ?? dataCols.filter((c) => !c.derived).map((c) => c.name),
  }
}

export function experimentSummary({ result, counts }: ExperimentPreview, layout: Layout) {
  return tx(
    '将{0}作为分析数据，共 {1} 行，有效反应时 {2} 次。保留统计报告，可恢复原表。原筛选和变量设置不再生效。',
    'Use the {0} for analysis with {1} rows and {2} valid RTs. Reports are kept and the original data can be restored. Filters and variable settings no longer apply.',
    layout === 'wide' ? tx('宽表', 'wide table') : tx('长表', 'long table'),
    result[layout].length,
    counts.valid ?? 0,
  )
}

function auditTable({ reasons, data, names }: ExperimentPreview, tr: Translate) {
  const unique = uniqueNames(names)
  const head = [
    unique(tr('筛选前行号', 'Original row')),
    unique(tr('反应时核查', 'RT review')),
    ...names,
  ]
  const labels = trialLabels(tr)
  return {
    head,
    total: data.length,
    cell: (i: number, j: number) => {
      if (!j) return i + 1
      if (j === 1) return labels[reasons[i]]
      const name = names[j - 2]
      return Object.hasOwn(data[i], name) ? data[i][name] : undefined
    },
  }
}

export function trialTable(
  preview: ExperimentPreview,
  layout: Layout | 'audit',
  tr: Translate = tx,
) {
  checkRevision(preview.revision)
  return layout === 'audit'
    ? auditTable(preview, tr)
    : aggregateTable(preview.result, preview.step, layout, preview.names)
}

export function downloadTrials(
  preview: ExperimentPreview,
  layout: Layout | 'audit',
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  return downloadSheet(
    materialize(trialTable(preview, layout)).data,
    'xlsx',
    'trials-' + layout,
    signal,
  )
}
