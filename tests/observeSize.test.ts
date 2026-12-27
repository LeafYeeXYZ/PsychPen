import { afterEach, expect, it, vi } from 'vite-plus/test'

import { observeSize } from '../src/lib/observeSize'
import { yieldToPaint } from '../src/lib/utils'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('进度提示等待一次绘制，取消任务或后台暂停帧回调时不会遗留计时器', async () => {
  vi.useFakeTimers()
  const cancel = vi.fn()
  const frame = vi.fn((_cb: FrameRequestCallback) => 28)
  vi.stubGlobal('document', { hidden: false })
  vi.stubGlobal('requestAnimationFrame', frame)
  vi.stubGlobal('cancelAnimationFrame', cancel)
  const ready = vi.fn()
  const next = yieldToPaint().then(ready)
  frame.mock.calls[0][0](0)
  expect(ready).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await next
  expect(ready).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)

  const controller = new AbortController()
  const aborted = yieldToPaint(controller.signal)
  controller.abort()
  await aborted
  expect(cancel).toHaveBeenCalledWith(28)
  expect(vi.getTimerCount()).toBe(0)

  const paused = yieldToPaint()
  await vi.advanceTimersByTimeAsync(50)
  await paused
  expect(vi.getTimerCount()).toBe(0)
  vi.stubGlobal('document', { hidden: true })
  await yieldToPaint()
  expect(frame).toHaveBeenCalledTimes(3)
})

it('快速缩放只在一帧后重绘一次，移除图表时断开观察并取消后续重绘', () => {
  let notify: () => void = vi.fn()
  let draw: FrameRequestCallback = vi.fn()
  const disconnect = vi.fn()
  const observe = vi.fn()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        notify = callback
      }
      observe = observe
      disconnect = disconnect
    },
  )
  const request = vi.fn((callback: FrameRequestCallback) => {
    draw = callback
    return 28
  })
  const cancel = vi.fn()
  vi.stubGlobal('requestAnimationFrame', request)
  vi.stubGlobal('cancelAnimationFrame', cancel)
  const node = { isConnected: true, clientHeight: 60, clientWidth: 20 }
  const resize = vi.fn()
  vi.stubGlobal('document', { body: node })
  const cleanup = observeSize(document.body, resize)
  expect(observe).toHaveBeenCalledWith(node)
  notify()
  notify()
  expect(resize).not.toHaveBeenCalled()
  expect(request).toHaveBeenCalledOnce()
  draw(0)
  expect(resize).toHaveBeenCalledOnce()
  node.clientWidth = 0
  notify()
  draw(1)
  node.isConnected = false
  node.clientWidth = 30
  notify()
  draw(2)
  expect(resize).toHaveBeenCalledOnce()
  notify()
  cleanup()
  expect(cancel).toHaveBeenCalledWith(28)
  expect(disconnect).toHaveBeenCalledOnce()
})
