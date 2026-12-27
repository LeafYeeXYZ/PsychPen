import { afterEach, expect, it, vi } from 'vite-plus/test'

import { observeSize } from '../src/lib/observeSize'

afterEach(() => vi.unstubAllGlobals())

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
