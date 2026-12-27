import { describe, expect, it, vi } from 'vite-plus/test'

import { powerReport } from '../src/lib/calculates/power'
import { engineFor } from '../src/lib/calculates/task'
import { noncentralPower } from '../src/lib/statistics/distribution/noncentral'
import { calculatePower, type PowerOptions } from '../src/lib/statistics/power'

vi.mock('webr', () => {
  throw Error('检验力无需加载 webR')
})

const pause = () => Promise.resolve()
const signal = new AbortController().signal
const base: PowerOptions = {
  kind: 'independent',
  mode: 'size',
  alpha: 0.05,
  target: 0.8,
  effect: 0.5,
  groups: 3,
  predictors: 4,
  tested: 1,
  loss: 10,
}
const solve = (options: Partial<PowerOptions>) => calculatePower({ ...base, ...options }, pause)

describe('检验力与样本量', () => {
  it.each([
    ['one', 0.5, 1, 34, 38, 0.8077775013, 0.495028098],
    ['paired', 0.5, 1, 34, 38, 0.8077775013, 0.495028098],
    ['independent', 0.5, 2, 64, 72, 0.8014595579, 0.6895719945],
    ['anova', 0.25, 3, 53, 59, 0.8048872853, 0.3120502743],
    ['regression', 0.15, 1, 55, 62, 0.8042089206, 0.247138532],
    ['correlation', 0.3, 1, 85, 95, 0.8043956918, 0.4596889809],
  ] as const)(
    '%s 的整数下界、每组招募量和反解',
    async (kind, effect, k, n, recruit, p, sensitivity) => {
      const opts = { kind, effect }
      const result = await solve(opts)
      expect(result).toMatchObject({ n, k, recruit })
      expect(result.p).toBeCloseTo(p, 8)
      expect((await solve({ ...opts, mode: 'power', number: n - 1 })).p).toBeLessThan(0.8)
      const inverse = await solve({ kind, mode: 'sensitivity', number: 34, effect: undefined })
      expect(inverse.e).toBeCloseTo(sensitivity, 8)
      expect(inverse.p).toBeCloseTo(0.8, 12)
      expect((await solve({ kind, mode: 'power', number: 34, effect: inverse.e })).p).toBeCloseTo(
        0.8,
        12,
      )
    },
  )
  it('单样本与配对检验的 d 定义对应，双尾等组 t 与两组 ANOVA 的 f=d/2 等价', async () => {
    for (const number of [2, 5, 80, 1000000]) {
      const opts = { mode: 'power' as const, number, effect: 0.4 }
      const a = await solve(opts)
      const b = await solve({ ...opts, kind: 'anova', groups: 2, effect: 0.2 })
      expect(a.p).toBeCloseTo(b.p, 13)
      const one = await solve({ ...opts, kind: 'one' })
      const paired = await solve({ ...opts, kind: 'paired' })
      expect(one.p).toBe(paired.p)
    }
  })
  it('单尾与双尾的概率及方向，含临界值为零或负数', async () => {
    expect((await solve({ alternative: 'one' })).n).toBe(51)
    expect(noncentralPower(0.5, 1, 31, true)(1)).toBeCloseTo(0.8413447460685429, 13)
    expect(noncentralPower(0.999999, 1, 1e6, true)(0.2)).toBeCloseTo(0.9999999006958, 12)
    expect(noncentralPower(0.05, 1, 1, true)(0)).toBe(0.05)
    expect(noncentralPower(0.05, 1, 100, true)(2)).toBeGreaterThan(noncentralPower(0.05, 1, 100)(2))
    const upper = noncentralPower(0.025, 1, 12, true)(4)
    const lower = 1 - noncentralPower(0.975, 1, 12, true)(4)
    expect(upper + lower).toBeCloseTo(noncentralPower(0.05, 1, 12)(4), 13)
  })
  it('小分母自由度、大非中心参数和上限组数均返回有效概率', async () => {
    expect(
      (
        await solve({
          kind: 'regression',
          mode: 'power',
          number: 502,
          predictors: 500,
          tested: 500,
          effect: 100,
          alpha: 1e-6,
        })
      ).p,
    ).toBeCloseTo(0.00001007469396535, 13)
    expect(
      (await solve({ kind: 'anova', mode: 'power', number: 1e6, groups: 100, effect: 100 })).p,
    ).toBe(1)
    expect((await solve({ kind: 'one', effect: 100 })).n).toBe(2)
    const high = await solve({
      kind: 'regression',
      mode: 'size',
      effect: 100,
      predictors: 500,
      tested: 1,
    })
    expect(high.n).toBe(502)
    const f = noncentralPower(0.25, 9, 99999900)
    expect(f(0.2)).toBeCloseTo(0.26615342413385557, 12)
    for (const lambda of [2, 10, 60, 120, 2000])
      expect(f(lambda - 0.0001)).toBeLessThanOrEqual(f(lambda + 0.0001) + 1e-14)
  })
  it('拒绝不合法的效应量、研究设计、目标或求解范围', async () => {
    await expect(solve({ kind: 'regression', mode: 'power', number: 5 })).rejects.toThrow('至少')
    await expect(solve({ kind: 'regression', tested: 5 })).rejects.toThrow('新加入')
    await expect(solve({ kind: 'anova', groups: 101 })).rejects.toThrow('组数')
    await expect(solve({ target: 0.05 })).rejects.toThrow('目标')
    await expect(solve({ loss: 100 })).rejects.toThrow('流失')
    await expect(solve({ effect: 0 })).rejects.toThrow('效应量')
    await expect(solve({ effect: 1e-6 })).rejects.toThrow('100 万')
    await expect(
      solve({ kind: 'one', mode: 'sensitivity', number: 2, alpha: 1e-6 }),
    ).rejects.toThrow('范围')
    expect(() => noncentralPower(0.05, 1, 12)(NaN)).toThrow('参数')
  })
  it('无需数据，支持取消后复算，不保留 R 会话', async () => {
    const controller = new AbortController()
    const job = powerReport([], base, controller.signal)
    controller.abort()
    await expect(job).rejects.toBe(controller.signal.reason)
    await expect(powerReport([], base, controller.signal)).rejects.toBe(controller.signal.reason)
    const report = await powerReport([], base, signal)
    expect(report).toContain('| 0.5 | 2 | 64 | 128 | 0.80146 |')
    expect(report).toContain('144 人')
    expect(engineFor(signal)).toBeUndefined()
  })
})
