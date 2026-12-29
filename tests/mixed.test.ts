import { describe, expect, it, vi } from 'vite-plus/test'

import { mixedModel } from '../packages/psychpen/src/core/mixed'
import { prepare, sequence } from '../packages/psychpen/src/core/mixed/design'
import { profiler } from '../packages/psychpen/src/core/mixed/profile'
import { multilevelReport, longitudinalReport } from '../src/lib/calculates/mixed'
import { longitudinalDesign, multilevelDesign } from '../src/lib/calculates/mixedDesign'
vi.mock(import('../src/lib/calculates/runMixed'), () => import('./fixtures/mixed'))
const signal = new AbortController().signal
const data = Array.from({ length: 180 }, (_, i) => {
  const id = Math.floor(i / 5),
    t = i % 5,
    g = id % 2,
    z = Math.cos(id * 2.18)
  const x = Math.sin(0.71 * i) + 0.45 * z
  const y =
    5 +
    0.55 * x +
    1.2 * g +
    0.32 * t +
    g * 0.43 * t +
    Math.cos(0.23 * id) * 1.4 +
    Math.sin(0.68 * id) * 0.39 * t +
    Math.sin(3.61 * i) * 0.52 +
    Math.cos(2.1 * i) * 0.53
  return { id, t, g, x, y, z }
}).filter((_, i) => i % 17 !== 0)
const hlm = {
  y: 'y',
  cluster: 'id',
  within: ['x'],
  between: ['z'],
  interaction: 'x',
  moderator: 'z',
}
const lmm = { y: 'y', subject: 'id', time: 't', group: 'g', controls: ['x'] }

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

describe('聚类与长表输入', () => {
  it('组内偏差的和在每组均为零，连续二层预测变量按行加权中心化', () => {
    const { ids, terms } = multilevelDesign(data, hlm)
    for (const group of new Set(ids))
      expect(terms[0].values.reduce((s, x, i) => (ids[i] === group ? s + x : s), 0)).toBeCloseTo(
        0,
        10,
      )
    for (const term of terms.slice(1, 3))
      expect(term.values.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 10)
    expect(multilevelDesign(data, { cluster: 'id', y: 'y' }).terms).toHaveLength(0)
    expect(
      multilevelDesign(data, { ...hlm, group: 'g', moderator: 'g', slope: 'x' }).random?.values,
    ).toEqual(terms[0].values)
  })
  it('拒绝不变的一层预测、错分层和不完整的交互', () => {
    expect(() => multilevelDesign(data, { ...hlm, between: ['t'] })).toThrow('同一 ID')
    expect(() => multilevelDesign(data, { ...hlm, within: ['g'], interaction: 'g' })).toThrow(
      '无组内变异',
    )
    expect(() => multilevelDesign(data, { ...hlm, interaction: undefined })).toThrow('跨层')
    expect(() => multilevelDesign(data, { ...hlm, slope: 't' })).toThrow('随机斜率')
    expect(() => multilevelDesign(data.slice(0, 7), hlm)).toThrow('三个 ID')
    expect(() => multilevelDesign(data, { ...hlm, within: ['z'] })).toThrow('重复')
  })
  it('在分配交互项之前限制设计矩阵，不受旧版被试内稠密矩阵大小限制', () => {
    const wide = Array.from({ length: 120 }, (_, i) => ({
      id: i % 10,
      g: i % 10,
      t: Math.floor(i / 10),
      y: i,
    }))
    expect(() => longitudinalDesign(wide, { ...lmm, controls: [], timeMode: 'factor' })).toThrow(
      '固定效应参数过多',
    )
    const dense = Array.from({ length: 4500 }, (_, i) => ({ id: i % 3, t: i, y: i % 9 }))
    expect(() =>
      longitudinalDesign(dense, { subject: 'id', time: 't', y: 'y', residual: 'ar1' }),
    ).not.toThrow()
  })
  it('长表的参照顺序与轨迹矩阵一致，AR(1) 不允许重复或分数时间', () => {
    const ar = { ...lmm, residual: 'ar1' as const }
    const base = longitudinalDesign(data, { ...ar, reference: '1' })
    expect(base.levels).toEqual(['1', '0'])
    expect(base.trajectory.predictions.slice(0, 5)).toEqual([1, 0, 0, 0, 0])
    expect(() => longitudinalDesign([...data, data[0]], ar)).toThrow('AR(1)')
    expect(() =>
      longitudinalDesign(
        data.map((r) => ({ ...r, t: r.t / 2 })),
        ar,
      ),
    ).toThrow('整数')
    expect(() => longitudinalDesign(data, { ...lmm, reference: 'C' })).toThrow('参照组')
    expect(() => longitudinalDesign(data, { ...lmm, group: 'x', controls: [] })).toThrow('同一 ID')
  })
})

describe('原生混合模型与独立 R 公式基准', () => {
  it('同一样本的零模型、分解与跨层交互', async () => {
    const result = await multilevelReport([...data, { id: 1 }], hlm, signal)
    expect(result).toContain('排除 1 条')
    expect(result).toContain('ICC = <i>.573')
    expect(result).toContain('x（组内） | <i>.645')
    expect(result).toContain('x（组均值） | <i>.079')
    expect(result).toContain('x（组内） × z | <i>-.149')
    expect(result).toContain('622.828')
    const baseline = await multilevelReport(data, { y: 'y', cluster: 'id' }, signal)
    expect(baseline).toContain('629.694')
  })
  it('不齐时间的随机斜率与组间轨迹，交换参照组后方向翻转', async () => {
    const opt = { ...lmm, random: 'slope' as const }
    const { report, chart } = await longitudinalReport(data, opt, signal)
    expect(report).toContain('463.399')
    expect(report).toContain('t × g［1］ | <i>.376')
    expect(report).toContain('随机斜率方差 | <i>.035')
    expect(chart.series[0].data[0]).toEqual([0, expect.closeTo(5.12589, 4)])
    const other = await longitudinalReport(data, { ...opt, reference: '1' }, signal)
    expect(other.report).toContain('t × g［0］ | <i>-.376')
    expect(other.chart.series[1].data[0]).toEqual([0, expect.closeTo(5.12589, 4)])
  })
  it('分类时间、AR(1) 和 ML，交互检验匹配 anova.lme 的四自由度联合检验', async () => {
    const { report } = await longitudinalReport(
      data,
      { ...lmm, timeMode: 'factor', method: 'ML', residual: 'ar1' },
      signal,
    )
    expect(report).toContain('AR(1) 系数 | <i>-.038')
    expect(report).toContain('t × g | 4 | 124 | <i>6.114')
    expect(report).toContain('477.150')
    expect(report).not.toMatch(/NaN|undefined|Infinity/)
  })
  it('共线性和零残差设计不能发布虚假显著结果', async () => {
    await expect(
      longitudinalReport(
        data.map((r) => ({ ...r, f: 2 * r.t })),
        { ...lmm, controls: ['f'] },
        signal,
      ),
    ).rejects.toThrow('不满秩')
    await expect(
      longitudinalReport(
        data.map((r) => ({ ...r, y: 2 * r.t + 1 })),
        lmm,
        signal,
      ),
    ).rejects.toThrow('完全预测')
  })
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

it('随机截距方差为零时接受边界解并给出提示', async () => {
  const raw = Array.from({ length: 60 }, (_, i) => ({ id: Math.floor(i / 3), y: i % 3 }))
  const report = await multilevelReport(raw, { cluster: 'id', y: 'y' }, signal)
  expect(report).toContain('接近边界')
  expect(report).not.toMatch(/NaN|Infinity/)
})
