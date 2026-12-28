import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { closeR, rSessionCounts, runR } from '../src/lib/calculates/r/runtime'
import { engineFor } from '../src/lib/calculates/task'

const fake = vi.hoisted(() => ({
  init: vi.fn<() => Promise<void>>(),
  closed: vi.fn(),
  version: vi.fn<() => Promise<string>>(),
  install: vi.fn<() => Promise<void>>(),
  present: vi.fn<() => Promise<boolean>>(),
  compute: vi.fn<() => Promise<string[]>>(),
}))
vi.mock('webr', () => ({
  WebR: class {
    init = fake.init
    installPackages = fake.install
    evalRBoolean = fake.present
    evalRString = fake.version
    evalRRaw = fake.compute
    close = fake.closed
    flush = () => Promise.resolve([])
  },
}))
beforeEach(() => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  fake.init.mockResolvedValue()
  fake.install.mockResolvedValue()
  fake.present.mockResolvedValue(true)
  fake.version.mockResolvedValue('R test lavaan 3')
  fake.compute.mockResolvedValue(['value\t1\t8'])
})
afterEach(() => {
  closeR()
  vi.useRealTimers()
})
function run(signal: AbortSignal = new AbortController().signal) {
  return runR(
    { script: '', columns: [[1]], dependency: 'lavaan', params: {}, failure: '计算失败' },
    signal,
  )
}
describe('会话生命周期', () => {
  it('十次复用只安装一次，最后一次使用 60 秒后关闭，不保留定时器', async () => {
    const owner = new AbortController()
    for (let i = 0; i < 10; i++) {
      expect((await run(owner.signal)).row('value')).toEqual([8])
      expect(rSessionCounts()).toEqual({ active: 0, idle: 1 })
      vi.advanceTimersByTime(59999)
      expect(fake.closed).not.toHaveBeenCalled()
    }
    expect(engineFor(owner.signal)).toBe('R test lavaan 3')
    expect(fake.install).toHaveBeenCalledOnce()
    expect(fake.version).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(1)
    expect(fake.closed).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
    expect(rSessionCounts()).toEqual({ active: 0, idle: 0 })
  })
  it('重复的页面清理可终止在途请求，新任务可重启', async () => {
    const waiting = Promise.withResolvers<string[]>()
    fake.compute.mockReturnValueOnce(waiting.promise)
    const job = run()
    await vi.advanceTimersByTimeAsync(0)
    expect(rSessionCounts().active).toBe(1)
    closeR()
    closeR()
    await expect(job).rejects.toMatchObject({ name: 'AbortError' })
    waiting.resolve([])
    expect(fake.closed).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
    expect((await run()).row('value')).toEqual([8])
  })
  it('并发会话只保留一个空闲实例', async () => {
    await Promise.all([run(), run()])
    expect(fake.closed).toHaveBeenCalledOnce()
    expect(rSessionCounts()).toEqual({ active: 0, idle: 1 })
    closeR()
    expect(fake.closed).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('下载失败只重试一次，缺包不得报告计算成功', async () => {
    fake.install.mockRejectedValueOnce(new Error('network unavailable'))
    fake.present.mockResolvedValueOnce(false)
    await expect(run()).rejects.toThrow('lavaan 加载失败')
    expect(fake.install).toHaveBeenCalledTimes(2)
    expect(fake.compute).not.toHaveBeenCalled()
    expect(rSessionCounts()).toEqual({ active: 0, idle: 0 })
    expect((await run()).row('value')).toEqual([8])
  })
  it('初始化超时与数值错误使用不同提示，均销毁会话', async () => {
    const pending = Promise.withResolvers<void>()
    fake.init.mockReturnValueOnce(pending.promise)
    const result = expect(run()).rejects.toThrow('加载失败')
    await vi.advanceTimersByTimeAsync(120001)
    await result
    pending.resolve()
    fake.compute.mockRejectedValueOnce(new Error('singular'))
    await expect(run()).rejects.toThrow('计算失败')
    expect(fake.closed).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })
})
