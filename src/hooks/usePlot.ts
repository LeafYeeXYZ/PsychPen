import { Form } from 'antd'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { sleep } from '../lib/utils'
import { useData } from './useData'
import { useNav } from './useNav'
import { usePlotRequest } from './usePlotRequest'
import { showProcessing } from './useProcessing'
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
  return new Error('绘图参数不正确，请检查选择的变量')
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

  const drawing = useRef(false)
  async function draw(values?: T) {
    const mounted = lifecycle.current
    if (!mounted || drawing.current) return
    drawing.current = true
    const task = values ? undefined : request
    const signal = task ? AbortSignal.any([task.signal, mounted.signal]) : mounted.signal
    const message = useStates.getState().messageApi
    let hide: (() => void) | undefined
    setDisabled(true)
    try {
      signal.throwIfAborted()
      const options = values ?? (await form.validateFields())
      signal.throwIfAborted()
      hide = showProcessing(signal)
      if (useData.getState().isLargeData) await sleep()
      signal.throwIfAborted()
      const start = Date.now()
      await generate(options, signal)
      signal.throwIfAborted()
      usePlotRequest.setState({
        current: { plotId, values: options, page: useNav.getState().activePlotsViewSubPage },
      })
      setRendered(true)
      task?.complete()
      if (!task) message?.success(`绘图完成，用时 ${Date.now() - start} 毫秒`)
    } catch (error) {
      if (!signal.aborted) {
        const reason = plotError(error)
        if (task) task.fail(reason)
        else message?.error(reason.message)
      }
    } finally {
      drawing.current = false
      hide?.()
      if (!mounted.signal.aborted) setDisabled(false)
    }
  }

  const drawFromRequest = useEffectEvent(() => void draw())
  useEffect(() => {
    const mounted = new AbortController()
    lifecycle.current = mounted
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
    rendered,
    preset: request?.values,
    formProps: {
      form,
      initialValues: { ...defaults, ...request?.values },
      disabled,
      onFinish: (values: T) => void draw(values),
    },
  }
}
