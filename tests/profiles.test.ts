import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { profileInput } from '../src/lib/calculates/profileReport'
import { runWorker, trackTask } from '../src/lib/calculates/task'

describe('潜在剖面输入', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ x: i, y: i % 3, secret: '不可传给 Worker' }))
  const opt = {
    variables: ['x', 'y'],
    starts: 12,
    seed: 80,
    maxClasses: 2,
    variance: 'equal' as const,
    scale: 'raw' as const,
  }
  it('只传递所选列，并将估计选项转换为 Worker 输入', () => {
    const input = profileInput(rows, { ...opt, variance: 'varying', scale: 'z' })
    expect(input.columns).toEqual([
      Float64Array.from(rows, (r) => r.x),
      Float64Array.from(rows, (r) => r.y),
    ])
    expect(input.varying).toBe(true)
    expect(input.standardized).toBe(true)
    expect(JSON.stringify(input)).not.toContain('secret')
  })
  it('拒绝重复变量、无效参数和样本不足', () => {
    expect(() => profileInput(rows, { ...opt, variables: ['x', 'x'] })).toThrow('重复')
    expect(() => profileInput(rows, { ...opt, selected: 3 })).toThrow('候选范围')
    expect(() => profileInput(rows, { ...opt, seed: -1 })).toThrow('随机种子')
    expect(() => profileInput(rows.slice(0, 8), opt)).toThrow('不足')
  })
})

class TestWorker extends EventTarget {
  postMessage = vi.fn()
  terminate = vi.fn()
  send(data: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
}
afterEach(() => {
  vi.unstubAllGlobals()
})
describe('计算 Worker 的生命周期', () => {
  it.each([
    'abort',
    'success',
    'messageerror',
    'error',
    'post',
    'malformed',
    'empty',
    'crash',
    'pagehide',
  ] as const)('%s 时均移除进度监听并释放 Worker', async (mode) => {
    const view = new EventTarget()
    vi.stubGlobal('window', view)
    const worker = new TestWorker()
    const controller = new AbortController()
    const progress = vi.fn()
    const untrack = trackTask(controller.signal, progress)
    if (mode === 'post')
      worker.postMessage.mockImplementation(() => {
        throw new Error('clone failed')
      })
    const job = runWorker<number>(
      () => Object.assign(worker, { onerror: null, onmessage: null, onmessageerror: null }),
      {},
      controller.signal,
    )
    worker.send({ progress: '进度' })
    if (mode === 'malformed') worker.send({ report: 1 })
    if (mode === 'empty') worker.send(null)
    if (mode === 'crash') worker.dispatchEvent(new Event('error'))
    if (mode === 'pagehide') view.dispatchEvent(new Event('pagehide'))
    if (mode === 'abort') controller.abort()
    if (mode === 'success') worker.send({ result: 1 })
    if (mode === 'messageerror') worker.dispatchEvent(new Event('messageerror'))
    if (mode === 'error') worker.send({ error: '出错' })
    if (mode === 'success') await expect(job).resolves.toBe(1)
    else await expect(job).rejects.toThrow()
    expect(worker.terminate).toHaveBeenCalledTimes(1)
    worker.send({ progress: '已停止' })
    expect(progress).toHaveBeenCalledTimes(mode === 'post' ? 0 : 1)
    untrack()
  })
})
