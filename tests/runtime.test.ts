import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { latentModel, type CfaInput, type LatentInput } from '../packages/psychpen/src/core/latent'
import { runLatent } from '../src/lib/calculates/runLatent'
import { activeWorkers, trackTask } from '../src/lib/calculates/task'

const fixture = (): CfaInput => ({
  kind: 'cfa',
  sizes: [4],
  estimator: 'ML',
  fiml: true,
  steps: [],
  compare: false,
  groups: [
    Array.from({ length: 4 }, (_, j) =>
      Float64Array.from({ length: 100 }, (_row, i) =>
        j === 1 && i % 8 === 0 ? NaN : Math.sin(i * 0.4) + 0.7 * Math.cos(i * (j + 1)),
      ),
    ),
  ],
})
class LocalWorker extends EventTarget {
  static instances: LocalWorker[] = []
  terminate = vi.fn()
  constructor() {
    super()
    LocalWorker.instances.push(this)
  }
  postMessage(payload: LatentInput, transfer: Transferable[]) {
    const input = structuredClone(payload, { transfer })
    queueMicrotask(() => {
      if (this.terminate.mock.calls.length) return
      const send = (data: unknown) => this.dispatchEvent(new MessageEvent('message', { data }))
      try {
        send({ result: latentModel(input, (progress) => send({ progress })) })
      } catch (e) {
        send({ error: e instanceof Error ? e.message : '计算失败' })
      }
    })
  }
}
afterEach(() => {
  vi.unstubAllGlobals()
  expect(activeWorkers()).toBe(0)
  for (const worker of LocalWorker.instances) expect(worker.terminate).toHaveBeenCalledOnce()
  LocalWorker.instances = []
})
describe('CFA 与 SEM 的按需计算', () => {
  it('并发取消仅影响发起者，传递列缓冲区且保留 FIML 缺失值', async () => {
    vi.stubGlobal('Worker', LocalWorker)
    const canceled = new AbortController(),
      alive = new AbortController()
    const a = fixture(),
      b = fixture(),
      expected = latentModel(b)
    const first = runLatent(a, canceled.signal)
    const second = runLatent(b, alive.signal)
    expect(activeWorkers()).toBe(2)
    expect(b.groups[0].every((c) => c.byteLength === 0)).toBe(true)
    canceled.abort()
    await expect(first).rejects.toMatchObject({ name: 'AbortError' })
    await expect(second).resolves.toEqual(expected)
  })
  it('失败、进度回调中取消和离开页面后均可立即复算', async () => {
    vi.stubGlobal('Worker', LocalWorker)
    const win = new EventTarget()
    vi.stubGlobal('window', win)
    const owner = new AbortController(),
      signal = new AbortController().signal
    const bad = fixture()
    bad.groups[0][0].fill(1)
    await expect(runLatent(bad, signal)).rejects.toThrow('变异')
    const release = trackTask(owner.signal, () => owner.abort())
    try {
      await expect(runLatent(fixture(), owner.signal)).rejects.toMatchObject({ name: 'AbortError' })
    } finally {
      release()
    }
    const away = runLatent(fixture(), signal)
    win.dispatchEvent(new Event('pagehide'))
    await expect(away).rejects.toMatchObject({ name: 'AbortError' })
    expect(activeWorkers()).toBe(0)
    await expect(runLatent(fixture(), signal)).resolves.toMatchObject({ n: [100] })
  })
  it('预先取消时不创建 Worker 也不移交数据', async () => {
    vi.stubGlobal('Worker', LocalWorker)
    const input = fixture()
    await expect(runLatent(input, AbortSignal.abort())).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(LocalWorker.instances).toHaveLength(0)
    expect(input.groups[0][0][1]).toBeTypeOf('number')
  })
})
