import { describe, expect, it } from 'vite-plus/test'

import { mixedModel } from '../src/core/mixed'
import { prepare, sequence } from '../src/core/mixed/design'
import { profiler } from '../src/core/mixed/profile'
import { numericRows } from './datasets'

const study = numericRows('sleepstudy', ['Subject', 'Days', 'Reaction'])
const baseline = new Map(study.filter(([, t]) => t === 0).map(([id, , y]) => [id, y]))
const subjects = [...baseline.keys()]
// Seconds leave room for the extreme scale tests. One missing day exercises unequal lengths and AR(1) gaps.
const data = study
  .filter(([id, t]) => t > 0 && !(id === subjects[0] && t === 3))
  .map(([id, t, y]) => ({
    id: subjects.indexOf(id),
    t,
    y: y / 1000,
    x: Number(baseline.get(id)) / 1000,
  }))

describe('混合模型的剖面梯度', () => {
  it.each(['ML', 'REML'] as const)('%s 平衡设计的方差成分与解析解一致', (method) => {
    // The centered sums of squares are 16 for intercepts and 5 for slopes, with cross-product 4.
    // The residual (1, −2, 1)/4 is orthogonal to both design columns, leaving one df per subject.
    const time = Float64Array.from({ length: 12 }, (_, i) => (i % 3) - 1)
    const model = mixedModel({
      method,
      ids: Uint32Array.from(time, (_, i) => Math.floor(i / 3)),
      fixed: [time],
      blocks: [0],
      slope: time,
      outcome: time.map((t, i) => {
        const a = i < 6 ? -2 : 2
        const b = a / 4 + (i % 6 < 3 ? -1 : 1)
        return a + b * t + (t === 0 ? -0.5 : 0.25)
      }),
    })
    const df = method === 'ML' ? 4 : 3
    const residual = 6 / 16
    // Subtract σ²(X′X)⁻¹ from the coefficient covariance. The null residual includes time effects.
    const nullResidual = (4 * residual + 2 * 5) / 8
    expect(model.baseline[0]).toBeCloseTo(16 / df - nullResidual / 3, 11)
    expect(model.baseline[1]).toBeCloseTo(nullResidual, 11)
    expect(model.components[0]).toBeCloseTo(16 / df - residual / 3, 11)
    expect(model.components[1]).toBeCloseTo(residual, 11)
    expect(model.components[2]).toBeCloseTo(5 / df - residual / 2, 11)
    expect(model.components[3]).toBeCloseTo(4 / df, 11)
  })

  it('间隔不等的负 AR(1) 模型恢复已知的 ML 解', () => {
    // Six orthogonal, centered ±1 contrasts reproduce the model covariance exactly under ML.
    const visits = [0, 1, 3, 4]
    const ids = Uint32Array.from({ length: 32 }, (_, i) => Math.floor(i / 4))
    const time = Float64Array.from(ids, (_, i) => visits[i % 4])
    const outcome = new Float64Array(ids.length)
    for (let id = 0; id < 8; id++) {
      const a = id & 1 ? 1 : -1,
        b = id & 2 ? 1 : -1,
        c = id & 4 ? 1 : -1
      const noise = [c, a * b, a * c, b * c]
      let e = noise[0]
      for (let j = 0; j < visits.length; j++) {
        if (j) {
          const r = (-0.4) ** (visits[j] - visits[j - 1])
          e = r * e + Math.sqrt(1 - r * r) * noise[j]
        }
        outcome[id * 4 + j] = a + 0.5 * b * visits[j] + e
      }
    }
    const model = mixedModel({
      method: 'ML',
      ids,
      time,
      outcome,
      fixed: [time],
      slope: time,
      blocks: [0],
    })
    expect(model.components[0]).toBeCloseTo(1, 11)
    expect(model.components[1]).toBeCloseTo(1, 11)
    expect(model.components[2]).toBeCloseTo(0.25, 11)
    expect(model.components[3]).toBeCloseTo(0, 11)
    expect(model.components[5]).toBeCloseTo(-0.4, 11)
  })

  it.each(['ML', 'REML'] as const)(
    '%s 高组间方差下，平衡设计的截距方差和残差方差符合解析解',
    (method) => {
      const ids = Uint32Array.from({ length: 48 }, (_, i) => Math.floor(i / 3))
      const time = Float64Array.from(ids, (_, i) => (i % 3) - 1)
      const outcome = time.map(
        (t, i) => 4 + 3 * t + (ids[i] % 2 ? 32 : -32) + (t === 0 ? -0.5 : 0.25),
      )
      const fit = mixedModel({ method, ids, outcome, fixed: [time], blocks: [0] })
      const reml = Number(method === 'REML')
      // Each of 16 groups adds 6/16 to residual SS. REML deducts one df for the fixed slope.
      const residual = 6 / (32 - reml)
      const between = (16 * 32 ** 2) / (16 - reml) - residual / 3
      expect(Math.abs(fit.components[0] / between - 1)).toBeLessThanOrEqual(1e-12)
      expect(Math.abs(fit.components[1] - residual)).toBeLessThanOrEqual(1e-12)
      expect(Math.abs(fit.fixed[1][0] - 3)).toBeLessThanOrEqual(1e-12)
    },
  )

  it.each([
    [[0, 1, 2, 3, 4, 5], 32, null],
    [[0, 1, 3, 4], 2, 0.7],
    [[0, 1, 3, 4, 6, 7], 2, -0.7],
  ] as const)(
    '随机斜率 ML 解符合 10⁻¹² 上限（时间 %j，截距标准差 %i，AR 系数 %j）',
    (visits, sd, rho) => {
      // Orthogonal unit-variance innovations give the target covariance with divisor n.
      const ids = Uint32Array.from({ length: 16 * visits.length }, (_, i) =>
        Math.floor(i / visits.length),
      )
      const time = Float64Array.from(ids, (_, i) => visits[i % visits.length])
      const outcome = new Float64Array(ids.length)
      for (let id = 0; id < 16; id++) {
        const sign = (mask: number) =>
          [1, 2, 4, 8].reduce((v, bit) => (id & mask & bit ? -v : v), 1)
        let e = 0
        visits.forEach((t, j) => {
          const r = j && rho !== null ? rho ** (t - visits[j - 1]) : 0
          e = r * e + Math.sqrt(1 - r * r) * sign(3 + j)
          outcome[id * visits.length + j] = sd * sign(1) + sign(2) * t + e
        })
      }
      const model = mixedModel({
        method: 'ML',
        ids,
        time: rho === null ? undefined : time,
        outcome,
        fixed: [time],
        slope: time,
        blocks: [0],
      })
      const expected = [sd ** 2, 1, 1, 0, 0]
      if (rho !== null) expected.push(rho)
      for (const [i, ref] of expected.entries())
        expect(
          Math.abs(model.components[i] - ref) / Math.max(1, Math.abs(ref)),
        ).toBeLessThanOrEqual(1e-12)
    },
  )

  it('随机截距和斜率的相关不受因变量计量单位影响', () => {
    const time = Float64Array.from(data, (row) => row.t)
    const fit = (unit: number) =>
      mixedModel({
        method: 'REML',
        ids: Uint32Array.from(data, (row) => row.id),
        outcome: Float64Array.from(data, (row) => row.y * unit),
        fixed: [time],
        blocks: [0],
        slope: time,
      })
    const original = fit(1)
    expect(Math.abs(original.components[4])).toBeLessThan(1)
    for (const power of [-500, -330, 330, 500, 510]) {
      const model = fit(2 ** power)
      expect(model.fit[6] / (2 ** power) ** 2).toBeCloseTo(original.fit[6], 10)
      expect(model.baseline[2]).toBeCloseTo(original.baseline[2], 10)
      expect(model.components[4]).toBeCloseTo(original.components[4], 10)
      expect(model.fixed[1][3]).toBeCloseTo(original.fixed[1][3], 10)
      expect(model.tests[0][2]).toBeCloseTo(original.tests[0][2], 9)
    }
    for (const power of [-700, 700]) expect(() => fit(2 ** power)).toThrow(RangeError)
  })
  it.each(['ML', 'REML'] as const)(
    '%s 在不等组长、缺测时点和奇异方差边界与中心差分一致',
    (method) => {
      const time = Float64Array.from(data, (row) => row.t)
      for (const ar of [false, true])
        for (const slope of [false, true]) {
          const input = {
            method,
            ids: Uint32Array.from(data, (row) => row.id),
            outcome: Float64Array.from(data, (row) => row.y),
            fixed: [time, Float64Array.from(data, (row) => row.x)],
            blocks: [0, 1],
            slope: slope ? time : undefined,
            time: ar ? time : undefined,
          }
          const profile = profiler(prepare(input, sequence(input)))
          for (const c of [0, 0.6]) {
            const x = slope ? [1.3, -0.25, c] : [c]
            if (ar) x.push(-0.37)
            const score = profile(x, false, true)?.score
            expect(score).toHaveLength(x.length)
            score?.forEach((derivative, i) => {
              const at = (step: number) => profile(x.with(i, x[i] + step))?.value ?? NaN
              expect(derivative).toBeCloseTo((at(1e-5) - at(-1e-5)) / 2e-5, 7)
            })
          }
        }
    },
  )
})

it('长序列 AR(1) 按实测间距处理，输入的行顺序不影响结果', () => {
  const series = Array.from({ length: 4500 }, (_, i) => ({
    id: i % 3,
    t: Math.floor(i / 3) * 2,
    y: 1 + (i % 3) * 0.5 + 0.004 * i + Math.sin(0.42 * i) + 0.3 * Math.cos(i * 1.87),
  }))
  function fit(rows: typeof series) {
    const time = Float64Array.from(rows, (x) => x.t)
    return mixedModel({
      outcome: Float64Array.from(rows, (x) => x.y),
      ids: Uint32Array.from(rows, (x) => x.id),
      fixed: [time],
      time,
      blocks: [0],
      method: 'REML',
    })
  }
  const first = fit(series),
    other = fit(series.toReversed())
  expect(first.even).toBe(true)
  expect(first.components[5]).toBeGreaterThanOrEqual(0)
  expect(first.fixed[1][0]).toBeCloseTo(0.006, 4)
  expect(first.fit[0]).toBeCloseTo(other.fit[0], 6)
  expect(first.fit[4]).toBeCloseTo(other.fit[4], 5)
})

it('两层变量恢复原量尺，极小残差和巨大平移不会改变推断', () => {
  const t = Float64Array.from(data, (r) => r.t)
  const fit = (scaled: boolean) => {
    return mixedModel({
      ids: Uint32Array.from(data, (r) => r.id),
      outcome: Float64Array.from(data, (r) => (scaled ? 1e5 + r.y * 0.005 : r.y)),
      fixed: [t.map((v) => (scaled ? 10000 + v * 0.1 : v))],
      slope: t,
      blocks: [0],
      method: 'ML',
    })
  }
  const a = fit(false),
    b = fit(true)
  expect(b.fixed[1][0]).toBeCloseTo(a.fixed[1][0] * 0.05, 7)
  expect(b.fixed[1][3]).toBeCloseTo(a.fixed[1][3], 5)
  expect(b.components[0]).toBeCloseTo(a.components[0] * 0.005 ** 2, 8)
})
