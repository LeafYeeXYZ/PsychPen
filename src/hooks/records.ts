import { tx } from '../lib/locale'
import {
  entryOf,
  momentInput,
  type Origin,
  type Completed,
  type Plan,
  type Entry,
} from '../lib/records/archive'
import { validateForm, parameters } from '../lib/records/parameters'
import { checkSource, materialize, sameRecipe, sourceRows } from '../lib/records/recipe'
import { yieldToPaint } from '../lib/utils'
import { useData } from './useData'
import { STATISTICS_SUB_PAGES_LABELS as methods } from './useNav'

export function remember(result: Completed, origin: Origin, signal: AbortSignal) {
  const { study, dataRows, dataCols, record } = useData.getState()
  if (!study || signal.aborted) return
  try {
    const { columns, values } = validateForm(result.method, result.values, dataCols)
    const entry = entryOf({ ...result, values }, columns, study, dataRows, origin)
    record(entry)
    return entry.id
  } catch {
    const entry = entryOf(result, [], study, dataRows, origin)
    record(entry)
    useData.setState({
      archiveNotice: tx(
        '已保留报告，但当前参数不支持自动复算。请恢复参数后检查',
        'Report saved. Restore and check the settings before rerunning',
      ),
    })
    return entry.id
  }
}
export async function rerun(plan: Plan, original: boolean, signal: AbortSignal, previous?: Entry) {
  const { study, data, dataCols, dataRows, revision, record } = useData.getState()
  if (!study || !data) throw new Error(tx('请先导入数据', 'Import data first'))
  if (!previous || previous.study !== study.id) checkSource(study.recipe.source, plan.recipe.source)
  signal.throwIfAborted()
  await yieldToPaint(signal)
  signal.throwIfAborted()
  if (useData.getState().revision !== revision)
    throw new Error(tx('数据已变更，请重新复算', 'Data changed. Run the analysis again'))
  const moments = momentInput(plan)
  const different = original && !moments && !sameRecipe(plan.recipe, study.recipe)
  const method = methods[plan.method]
  const { tool, raw } = parameters(method, plan.values)
  let rows = dataRows,
    cols = dataCols
  if (different) {
    const base = useData.getState().base ?? sourceRows(data, study.recipe)
    const other = materialize(base, plan.recipe)
    rows = other.dataRows
    cols = other.dataCols
  }
  if (!rows.length && !moments)
    throw new Error(tx('本次筛选没有可用记录', 'No rows match this filter'))
  const { columns } = tool.resolve(raw, cols)
  const result = await tool.execute(raw, { rows, cols, signal })
  signal.throwIfAborted()
  if (useData.getState().revision !== revision)
    throw new Error(
      tx('数据已变更，未写入过期结果', 'Data changed. The outdated result was discarded'),
    )
  const next = entryOf(
    result,
    columns,
    different ? { ...study, revision: 0, recipe: plan.recipe } : study,
    rows,
    'replay',
    previous,
  )
  record(next)
  if (!useData.getState().records.some((x) => x.id === next.id))
    throw new Error(tx('复算结果超过本机记录容量', 'Rerun results exceed local storage capacity'))
  return next
}
