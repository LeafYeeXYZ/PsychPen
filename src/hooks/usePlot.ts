import { useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { useForm } from '../components/controls/Form'
import { trackTask } from '../lib/calculates/task'
import { tx } from '../lib/locale'
import {
  groupField,
  horizontalField,
  plotDefaults,
  plotFromForm,
  type PlotValues,
} from '../lib/plots/form'
import { generateFigure, plotColumns } from '../lib/plots/generate'
import { prepareFonts } from '../lib/plots/svg'
import type { SavedPlot } from '../lib/records/report'
import { yieldToPaint } from '../lib/utils'
import { useData } from './useData'
import { useNav, type PLOTS_SUB_PAGES_LABELS as Page } from './useNav'
import { readDraft, storeDraft } from './usePlotDrafts'
import { usePlotRequest } from './usePlotRequest'

function plotError(error: unknown) {
  if (error instanceof Error) return error
  return new Error(
    tx('绘图参数不正确，请检查选择的变量', 'Check your plot settings and selected variables.'),
  )
}
interface Result {
  item: SavedPlot
  values: PlotValues
}
export function usePlot(page: Page, revision: number) {
  const plotId = useId()
  const [source] = useState(() => {
    const { pending } = usePlotRequest.getState()
    const request = pending?.page === page ? pending : undefined
    const draft = readDraft(page)
    const defaults = plotDefaults(page)
    const initialValues = { ...defaults, ...(request?.values ?? draft?.values) }
    return { request, draft, initialValues }
  })
  const { request, draft, initialValues } = source
  const form = useForm<PlotValues>(initialValues)
  const [busy, setBusy] = useState(Boolean(request || draft?.applied))
  const [dirty, setDirty] = useState(draft?.dirty ?? false)
  const [result, setResult] = useState<Result>()
  const [notice, setNotice] = useState<string>()
  const [progress, setProgress] = useState(tx('正在生成图表', 'Drawing plot'))
  const lifecycle = useRef<AbortController | null>(null)
  const drawing = useRef<AbortController | null>(null)

  function invalidate() {
    const host = document.getElementById(plotId)
    if (host) host.dataset.stale = 'true'
    if (usePlotRequest.getState().current?.plotId === plotId)
      usePlotRequest.setState({ current: undefined })
  }
  function changed(changes: PlotValues) {
    invalidate()
    const primary = groupField[page],
      horizontal = horizontalField[page]
    if (primary && (primary in changes || (primary === 'groupVar' && 'type' in changes)))
      form.setFieldValue(['layout', 'order'], undefined)
    if (horizontal && (horizontal in changes || (horizontal === 'groupVar' && 'type' in changes)))
      form.setFieldValue(['layout', 'xOrder'], undefined)
    drawing.current?.abort()
    setNotice(undefined)
    setDirty(true)
    storeDraft(page, {
      revision,
      values: form.snapshot(),
      applied: result?.values ?? draft?.applied,
      resultId: result?.item.id ?? draft?.resultId,
      dirty: true,
    })
  }
  function undo() {
    const applied = result?.values ?? draft?.applied
    if (!applied) return
    storeDraft(page, {
      revision,
      values: applied,
      applied,
      resultId: result?.item.id ?? draft?.resultId,
      dirty: false,
    })
    usePlotRequest.setState((s) => ({ sequence: s.sequence + 1 }))
  }
  async function draw(mode: 'manual' | 'restore' | 'request', submitted?: PlotValues) {
    const mounted = lifecycle.current
    if (!mounted || drawing.current) return
    const task = mode === 'request' ? request : undefined
    const controller = new AbortController()
    drawing.current = controller
    const signal = AbortSignal.any([
      mounted.signal,
      controller.signal,
      ...(task ? [task.signal] : []),
    ])
    const untrack = trackTask(signal, setProgress)
    invalidate()
    setBusy(true)
    setNotice(undefined)
    setProgress(tx('正在生成图表', 'Drawing plot'))
    const restoringDirty = mode === 'restore' && !!draft?.dirty
    try {
      signal.throwIfAborted()
      const values = submitted ?? (mode === 'restore' ? draft?.applied : form.requireValues())
      if (!values) throw new Error(tx('请重新选择变量。', 'Select variables again.'))
      const spec = plotFromForm(page, values)
      const { dataRows, dataCols, study } = useData.getState()
      await yieldToPaint(signal)
      const figure = await generateFigure({ spec, rows: dataRows, cols: dataCols }, signal)
      signal.throwIfAborted()
      setProgress(tx('正在加载图中文字', 'Loading figure fonts'))
      await prepareFonts(figure)
      signal.throwIfAborted()
      if (
        !study ||
        useData.getState().revision !== revision ||
        useNav.getState().activePlotsViewSubPage !== page
      )
        throw new Error(tx('数据或页面已更改，请重画。', 'Data or page changed. Redraw the plot.'))
      const applied = { ...values }
      const resultId = mode === 'restore' && draft?.resultId ? draft.resultId : crypto.randomUUID()
      const item = {
        id: resultId,
        study: study.id,
        title: figure.title,
        columns: [...plotColumns(spec)],
        figure,
      }
      storeDraft(page, {
        revision,
        values: restoringDirty ? initialValues : applied,
        applied,
        resultId,
        dirty: restoringDirty,
      })
      flushSync(() => {
        setResult({ item, values: applied })
        setDirty(restoringDirty)
        setBusy(false)
      })
      signal.throwIfAborted()
      if (!restoringDirty) usePlotRequest.setState({ current: { plotId, page, values: applied } })
      task?.complete()
    } catch (error) {
      if (!mounted.signal.aborted) {
        const reason = signal.aborted
          ? new Error(tx('已取消绘图', 'Plot cancelled'))
          : plotError(error)
        setNotice(reason.message)
        setDirty(true)
        storeDraft(page, {
          revision,
          values: form.snapshot(),
          applied: result?.values ?? draft?.applied,
          resultId: result?.item.id ?? draft?.resultId,
          dirty: true,
        })
        if (task && !task.signal.aborted) task.fail(reason)
      }
    } finally {
      untrack()
      if (drawing.current === controller) drawing.current = null
      if (!mounted.signal.aborted) setBusy(false)
    }
  }
  const initialDraw = useEffectEvent(() => void draw(request ? 'request' : 'restore'))
  const clear = useEffectEvent(invalidate)
  useLayoutEffect(() => {
    const mounted = new AbortController()
    lifecycle.current = mounted
    window.addEventListener('pagehide', () => drawing.current?.abort(), { signal: mounted.signal })
    if (request || draft?.applied)
      queueMicrotask(() => {
        if (!mounted.signal.aborted) initialDraw()
      })
    return () => {
      mounted.abort()
      // A remount can start a replacement draw before the cancelled one settles.
      drawing.current = null
      clear()
      lifecycle.current = null
    }
  }, [request, draft])
  const stale = dirty || busy
  const message =
    notice ??
    (dirty && draft && !draft.applied && !result
      ? tx('数据或设置已更改，请重新生成图表。', 'Data or settings changed. Regenerate the plot.')
      : undefined)
  return {
    plot: {
      plotId,
      busy,
      stale,
      progress,
      notice: message,
      item: result?.item,
      cancel: () => drawing.current?.abort(),
      undo: dirty && (result || draft?.applied) ? undo : undefined,
    },
    formProps: {
      form,
      disabled: busy,
      onFinish: (values: PlotValues) => void draw('manual', values),
      onValuesChange: changed,
    },
  }
}
