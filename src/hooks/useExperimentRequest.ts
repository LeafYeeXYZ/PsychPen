import { create } from 'zustand'

import { tx } from '../lib/locale'
import type { ExperimentSettings, Layout } from '../lib/study/experiment'
import type { ExperimentPreview } from '../lib/study/experimentPreview'
import { useData } from './useData'
import { useNav, VARIABLE_SUB_PAGES_LABELS } from './useNav'

type Request = { preview: ExperimentPreview; layout: Layout }

export const useExperimentRequest = create<{ sequence: number; request?: Request }>(() => ({
  sequence: 0,
}))

const page = VARIABLE_SUB_PAGES_LABELS.EXPERIMENT

// A preview includes per-trial diagnostics. Release it when its workspace closes or changes.
function clear() {
  if (useExperimentRequest.getState().request) useExperimentRequest.setState({ request: undefined })
}
const unsubscribePage = useNav.subscribe((next) => {
  if (next.activeMainPage !== '变量' || next.activeVariableViewSubPage !== page) clear()
})
const unsubscribeData = useData.subscribe((next, previous) => {
  if (next.revision !== previous.revision) clear()
})

if (import.meta.hot)
  import.meta.hot.dispose(() => {
    unsubscribePage()
    unsubscribeData()
  })

export async function requestExperiment(
  settings: ExperimentSettings,
  layout: Layout,
  signal: AbortSignal,
) {
  if (settings.contrasts?.length && layout !== 'wide')
    throw new Error(tx('条件差值需要宽表', 'Condition differences require the wide table.'))
  const controller = new AbortController()
  const task = AbortSignal.any([signal, controller.signal])
  const cancel = () =>
    controller.abort(
      new Error(tx('工作区已变更，请重新预览', 'The workspace changed. Refresh the preview.')),
    )
  const leave = useNav.subscribe(cancel)
  const change = useData.subscribe((next, previous) => {
    if (next.revision !== previous.revision) cancel()
  })
  let request: Request
  let summary: string
  try {
    const { previewExperiment, experimentSummary, trialTable } =
      await import('../lib/study/experimentPreview')
    task.throwIfAborted()
    const preview = await previewExperiment(settings, task)
    task.throwIfAborted()
    request = { preview, layout }
    summary = trialTable(preview, layout).total
      ? tx(
          '{0} 当前数据未变。请在变量页核对预览后确认。',
          '{0} Data unchanged. Review the preview and confirm in Variables.',
          experimentSummary(preview, layout),
        )
      : tx(
          '没有可汇总的试次。当前数据未变，请在变量页核对排除原因。',
          'No trials to summarize. Data unchanged. Review exclusions in Variables.',
        )
  } finally {
    leave()
    change()
  }
  useExperimentRequest.setState(({ sequence }) => ({ sequence: sequence + 1, request }))
  useNav.setState({ activeMainPage: '变量', activeVariableViewSubPage: page })
  return summary
}
