import { randomizeRows, type RandomAllocation } from 'psychpen/sheet'

import { useData } from '../../hooks/useData'
import type { DataRow } from '../../types'
import { runWorker } from '../calculates/task'
import { getLanguage, tx } from '../locale'
import { downloadSheet } from '../sheet/load'
import { randomFrame, type RandomSettings, type RandomStep } from './randomization'

export interface RandomPreview {
  step: RandomStep
  revision: number
  allocation: RandomAllocation
  eligible: number
  filtered: number
  missing: number
  distinct: number
}

function checkRevision(revision: number) {
  if (revision !== useData.getState().revision)
    throw new Error(tx('数据已变更，请重新预览', 'The data changed. Refresh the preview.'))
}

export async function previewRandom(
  settings: RandomSettings,
  signal: AbortSignal,
): Promise<RandomPreview> {
  signal.throwIfAborted()
  const state = useData.getState()
  const { data, study, revision } = state
  if (!data || !study) throw new Error(tx('数据为空', 'No data'))
  const step: RandomStep = {
    ...structuredClone(settings),
    kind: 'random',
    filter: study.recipe.filter,
    filterSeed: study.recipe.seed,
  }
  const { strata, ...counts } = randomFrame(data, state, step)
  const { plan, seed } = step
  const groups =
    plan.kind === 'sample' ? 1 : plan.kind === 'equal' ? plan.groups : plan.values.length
  const large =
    data.length * (step.stratum ? groups : 1) > 50_000 ||
    (plan.kind === 'sample' && plan.size > 50_000)
  const allocation =
    large && typeof Worker !== 'undefined'
      ? await runWorker<RandomAllocation>(
          () =>
            new Worker(new URL('./random.worker.ts', import.meta.url), {
              type: 'module',
              name: 'psychpen-' + getLanguage(),
            }),
          [strata, plan, seed],
          signal,
        )
      : randomizeRows(strata, plan, seed)
  signal.throwIfAborted()
  checkRevision(revision)
  const distinct =
    plan.kind === 'sample'
      ? allocation.values.reduce<number>((n, value) => (value ? n + 1 : n), 0)
      : counts.eligible
  return { step, revision, allocation, ...counts, distinct }
}

export function randomSummary({
  step,
  eligible,
  filtered,
  missing,
  distinct,
  allocation,
}: RandomPreview) {
  const { name, plan, stratum, seed, id } = step
  const result =
    plan.kind === 'sample'
      ? tx(
          '新增「{0}」记录{1}抽样次数。共抽取 {2} 次，涉及 {3} 行。',
          'Add “{0}” for draw counts {1}. {2} draws from {3} distinct rows.',
          name,
          plan.replacement ? tx('有放回', 'with replacement') : tx('无放回', 'without replacement'),
          plan.size,
          distinct,
        )
      : tx(
          '新增「{0}」记录从 1 开始的组号。各组人数依次为 {1}。',
          'Add “{0}” for groups numbered from 1. Group sizes in order are {1}.',
          name,
          allocation.totals.join(tx('、', ', ')),
        )
  return [
    result,
    tx(
      '可用 {0} 行，筛选排除 {1} 行，分层缺失排除 {2} 行。保留全部原行和筛选，排除行留空。',
      '{0} eligible rows. Excluded by filter: {1}. Missing stratum: {2}. Keep all rows and the filter. Excluded rows stay blank.',
      eligible,
      filtered,
      missing,
    ),
    [
      stratum && tx('按「{0}」分层', 'Strata: {0}', stratum),
      id && tx('唯一 ID 为「{0}」', 'Unique ID: {0}', id),
      tx('种子 {0}', 'Seed {0}', seed),
    ]
      .filter(Boolean)
      .join(' · '),
  ].join('\n')
}

export function drawnRows({ revision, allocation }: RandomPreview) {
  checkRevision(revision)
  const { unfiltered, dataRows, dataCols } = useData.getState()
  const rows = unfiltered ?? dataRows
  const names = new Set(dataCols.map((c) => c.name))
  const base = tx('筛选前行号', 'Original row')
  let label = base
  for (let suffix = 2; names.has(label); suffix++) label = base + '_' + suffix
  // Sparse imports may have an all-missing column in the sample. Keep the entire header.
  const header = Object.fromEntries([...names].map((name) => [name, undefined]))
  const cache = new Map<number, DataRow>()
  return allocation.draws.map((index, i) => {
    const cached = cache.get(index)
    if (cached) return cached
    const row = { [label]: index + 1, ...(i === 0 ? header : {}), ...rows[index] }
    cache.set(index, row)
    return row
  })
}

export function downloadDraws(preview: RandomPreview, signal: AbortSignal) {
  signal.throwIfAborted()
  return downloadSheet(drawnRows(preview), 'xlsx', 'sample', signal)
}
