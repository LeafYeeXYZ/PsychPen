import { Form } from 'antd'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { trackTask } from '../lib/calculates/task'
import { tx } from '../lib/locale'
import { yieldToPaint } from '../lib/utils'
import { useData } from './useData'
import { useNav } from './useNav'
import { usePlotRequest } from './usePlotRequest'
import { useStates } from './useStates'

function plotError(error: unknown) {
  if (error instanceof Error) return error
  if (
    error &&
    typeof error === 'object' &&
    'errorFields' in error &&
    Array.isArray(error.errorFields)
  ) {
    const message: unknown = error.errorFields[0]?.errors?.[0]
    if (typeof message === 'string') return new Error(message)
  }
  return new Error(
    tx('绘图参数不正确，请检查选择的变量', 'Check your plot settings and selected variables'),
  )
}

/** 手动提交和助手生成共用表单校验、绘图逻辑与取消处理。 */
export function usePlot<T extends object>(
  plotId: string,
  generate: (values: T, signal: AbortSignal) => void | Promise<void>,
  defaults: Partial<T> = {},
) {
  const [form] = Form.useForm<T>()
  const [request] = useState(() => {
    const { pending } = usePlotRequest.getState()
    if (pending?.page === useNav.getState().activePlotsViewSubPage) return pending
  })
  const [disabled, setDisabled] = useState(Boolean(request))
  const [rendered, setRendered] = useState(false)
  const lifecycle = useRef<AbortController | null>(null)

  const drawing = useRef<AbortController | null>(null)
  const [notice, setNotice] = useState<string>()
  const [progress, setProgress] = useState(tx('正在生成图表', 'Drawing plot'))
  async function draw(values?: T) {
    const mounted = lifecycle.current
    if (!mounted || drawing.current) return
    const controller = new AbortController()
    drawing.current = controller
    const task = values ? undefined : request
    const signal = AbortSignal.any([
      mounted.signal,
      controller.signal,
      ...(task ? [task.signal] : []),
    ])
    const message = useStates.getState().messageApi
    setNotice(undefined)
    setProgress(tx('正在生成图表', 'Drawing plot'))
    const untrack = trackTask(signal, setProgress)
    setDisabled(true)
    try {
      signal.throwIfAborted()
      const options = values ?? (await form.validateFields())
      signal.throwIfAborted()
      if (useData.getState().isLargeData) await yieldToPaint(signal)
      signal.throwIfAborted()
      await generate(options, signal)
      signal.throwIfAborted()
      usePlotRequest.setState({
        current: { plotId, values: options, page: useNav.getState().activePlotsViewSubPage },
      })
      setRendered(true)
      task?.complete()
    } catch (error) {
      if (!mounted.signal.aborted) {
        const reason = signal.aborted
          ? new Error(tx('已取消绘图', 'Plot cancelled'))
          : plotError(error)
        setNotice(reason.message)
        if (task && !task.signal.aborted) task.fail(reason)
        else if (rendered && !signal.aborted) message?.error(reason.message)
      }
    } finally {
      untrack()
      drawing.current = null
      if (!mounted.signal.aborted) setDisabled(false)
    }
  }

  const drawFromRequest = useEffectEvent(() => void draw())
  useEffect(() => {
    const mounted = new AbortController()
    lifecycle.current = mounted
    window.addEventListener('pagehide', () => drawing.current?.abort(), { signal: mounted.signal })
    // StrictMode 首轮模拟挂载后会立即清理，等表单和图表容器就绪再生成一次。
    if (request)
      queueMicrotask(() => {
        if (!mounted.signal.aborted) drawFromRequest()
      })
    return () => {
      mounted.abort()
      lifecycle.current = null
    }
  }, [request])
  return {
    plot: {
      plotId,
      rendered,
      busy: disabled,
      progress,
      notice,
      cancel: () => drawing.current?.abort(),
    },
    preset: request?.values,
    formProps: {
      form,
      initialValues: { ...defaults, ...request?.values },
      disabled,
      onFinish: (values: T) => void draw(values),
    },
  }
}
