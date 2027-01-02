import { describe, expect, it } from 'vite-plus/test'

import { summaryAnalysis as analyze, type SummaryInput } from '../src/tests'

const a = { n: 5, mean: 5, sd: Math.sqrt(5) }
const b = { n: 7, mean: 4, sd: Math.sqrt(14 / 3) }
const groups = [a, b, { n: 4, mean: 6, sd: Math.sqrt(10 / 3) }]
const r = 7 / Math.sqrt(440)
const mu = 0.5

// precision/summary.py checks these values independently with mpmath and base R.
function check(actual: (number | undefined)[], reference: number[]) {
  expect(actual).toHaveLength(reference.length)
  reference.forEach((value, i) =>
    expect(Math.abs((actual[i] ?? NaN) - value) / Math.max(1, Math.abs(value))).toBeLessThanOrEqual(
      1e-12,
    ),
  )
}

function test(input: SummaryInput, reference: number[]) {
  const result = analyze(input)
  check([result.t ?? result.z, result.p, ...(result.ci ?? [])], reference)
  return result
}

describe('inference from summary statistics', () => {
  it('computes t and Welch intervals for means and mean differences', () => {
    const one = test(
      { method: 'oneT', ...a, mu },
      [4.5, 0.010822550462608252, 2.2235548948022057, 7.776445105197794],
    )
    const pooled = test(
      { method: 'independentT', a, b, mu },
      [0.3897559777889522, 0.7048891012098059, -1.8583767523288415, 3.8583767523288417],
    )
    const welch = test(
      { method: 'welchT', a, b, mu },
      [0.3872983346207417, 0.7079758267666438, -1.9428435262413766, 3.9428435262413766],
    )
    expect(one).toMatchObject({ n: 5, df: 4, estimate: 5, se: 1 })
    expect(pooled).toMatchObject({ n: 12, df: 10, estimate: 1 })
    check(
      [one.cohenD, pooled.cohenD, welch.cohenD, welch.df, welch.se],
      [4.5 / a.sd, 0.5 / Math.sqrt(4.8), 0.5 / Math.sqrt(4.8), 60 / 7, Math.sqrt(5 / 3)],
    )
    expect(analyze({ method: 'mean', ...a }).ci).toEqual(one.ci)
    expect(analyze({ method: 'difference', a, b, pooled: true }).ci).toEqual(pooled.ci)
    expect(analyze({ method: 'difference', a, b }).ci).toEqual(welch.ci)
    expect(analyze({ method: 'difference', a, b }).p).toBeUndefined()
  })

  it('recovers the paired SD from matched summaries, including near-perfect correlation', () => {
    const pairs = { method: 'pairedT', n: 5, meanDiff: 2, mu } as const
    const values = [1.267731382092775, 0.2736659873429434, -1.2851341511493115, 5.285134151149312]
    const fit = test({ ...pairs, sdA: a.sd, sdB: Math.sqrt(5.5), r }, values)
    test({ ...pairs, sdDiff: Math.sqrt(7) }, values)
    check([fit.sdDiff, fit.cohenD], [Math.sqrt(7), 1.5 / Math.sqrt(7)])
    const near = analyze({ ...pairs, sdA: 1e180, sdB: 1e180, r: 1 - 2 ** -53 })
    check([near.sdDiff], [1e180 * 2 ** -26])
    expect(analyze({ ...pairs, sdA: 3, sdB: 2, r: 1 }).sdDiff).toBe(1)
  })

  it('uses known population SDs and preserves one-sided tails', () => {
    const x = { n: 5, mean: 5, sigma: 2 }
    const y = { n: 7, mean: 4, sigma: 3 }
    test(
      { method: 'oneZ', ...x, mu },
      [5.031152949374527, 4.875389996725502e-7, 3.246954918846837, 6.7530450811531635],
    )
    test(
      { method: 'independentZ', a: x, b: y, mu },
      [0.34621238235890717, 0.7291831097191396, -1.83058042463112, 3.83058042463112],
    )
    const right = analyze({
      method: 'oneZ',
      n: 1,
      mean: 12,
      sigma: 1,
      alternative: 'greater',
      alpha: 0.025,
    })
    check([(right.p ?? NaN) / 1.776482112077679e-33, right.ci?.[0]], [1, 12 - 1.959963984540054])
    expect(right.ci?.[1]).toBe(Infinity)
    const left = analyze({ method: 'oneT', ...a, mu, alternative: 'less', alpha: 0.025 })
    expect(left.ci?.[0]).toBe(-Infinity)
    check([left.p, left.ci?.[1]], [1 - 0.010822550462608252 / 2, 7.776445105197794])
  })

  it('matches ordinary and Welch ANOVA with unequal group sizes across measurement units', () => {
    for (const scale of [1, 1e-180, 1e180]) {
      const scaled = groups.map(({ n, mean, sd }) => ({ n, mean: mean * scale, sd: sd * scale }))
      const fit = analyze({ method: 'anova', groups: scaled })
      expect(fit).toMatchObject({ n: 16, df1: 2, df2: 13 })
      check([fit.f, fit.p, fit.eta2], [1.1697198275862069, 0.3410908511517756, 0.15251141552511416])
      const robust = analyze({ method: 'welchAnova', groups: scaled })
      expect(robust).toMatchObject({ n: 16, df1: 2 })
      expect(robust.eta2).toBeUndefined()
      check(
        [robust.f, robust.df2, robust.p],
        [1.2318298373197696, 7.7467727674624225, 0.3431552513253459],
      )
    }
  })

  it('retains Welch degrees of freedom with one nearly constant group', () => {
    const tiny = { ...b, sd: 1e-250 }
    const t = analyze({ method: 'welchT', a, b: tiny })
    const f = analyze({ method: 'welchAnova', groups: [a, tiny] })
    check([t.t, t.df, t.ci?.[0], t.ci?.[1]], [1, 4, 1 - 2.7764451051977943, 1 + 2.7764451051977943])
    check([f.f, f.df2, f.p], [1, 4, 0.373900966300059])
    expect(analyze({ method: 'welchT', a, b: { ...b, sd: 0 } }).ci).toEqual(t.ci)
    expect(analyze({ method: 'anova', groups: [a, { ...a, sd: 0 }] }).p).toBe(1)
  })

  it('omits Fisher intervals outside their domain', () => {
    test(
      { method: 'pearson', n: 5, r },
      [0.613155020597473, 0.5831283967052391, -0.7774550082203262, 0.9393981022810777],
    )
    expect(analyze({ method: 'pearson', n: 3, r })).toMatchObject({ df: 1, ci: undefined })
    for (const sign of [-1, 1])
      expect(analyze({ method: 'pearson', n: 5, r: sign })).toMatchObject({
        estimate: sign,
        t: sign * Infinity,
        p: 0,
        ci: undefined,
      })
  })

  it('gets variance, SD and Wilson score intervals, including boundary counts', () => {
    const limits = [1.7948025920436488, 41.28660991071339]
    check(analyze({ method: 'variance', n: 5, sd: a.sd }).ci ?? [], limits)
    check(analyze({ method: 'sd', n: 5, sd: a.sd }).ci ?? [], limits.map(Math.sqrt))
    check(
      analyze({ method: 'proportion', n: 19, successes: 7 }).ci ?? [],
      [0.19149512745135075, 0.5896046683519693],
    )
    expect(analyze({ method: 'proportion', n: 1, successes: 0 }).ci?.[0]).toBe(0)
    expect(analyze({ method: 'proportion', n: 1, successes: 1 }).ci?.[1]).toBe(1)
    const narrow = analyze({ method: 'variance', n: 3, sd: 1, alpha: 2e-20 })
    check([(narrow.ci?.[1] ?? NaN) * -Math.log1p(-1e-20)], [1])
  })

  it('rejects incomplete or conflicting paired information', () => {
    const pair = { method: 'pairedT', n: 12, meanDiff: 1 }
    for (const fields of [
      {},
      { sdA: 1, sdB: 1 },
      { sdDiff: 2, r: 0.5 },
      { sdA: 1, sdB: 1, r: 1 },
      { sdA: 1, sdB: 2, r: 0.5, n: 2 },
      { sdA: 0, sdB: 2, r: 0 },
    ])
      expect(() => Reflect.apply(analyze, null, [{ ...pair, ...fields }])).toThrow()
  })

  it('rejects impossible counts, invalid scales and invalid inference settings', () => {
    const zero = { ...a, sd: 0 }
    for (const input of [
      { method: 'oneT', ...a, n: 1.5 },
      { method: 'oneT', ...a, alpha: 1 },
      { method: 'oneT', ...a, mu: Infinity },
      { method: 'oneT', ...a, alternative: 'two' },
      { method: 'oneZ', n: 1, mean: 0, sigma: 0 },
      { method: 'independentZ', a, b },
      { method: 'welchT', a: zero, b: zero },
      { method: 'independentT', a, b: { ...b, n: Number.MAX_SAFE_INTEGER } },
      { method: 'difference', a, b, pooled: 'false' },
      { method: 'mean', ...zero },
      { method: 'variance', n: 2, sd: 1e200 },
      { method: 'sd', n: 2, sd: -1 },
      { method: 'proportion', n: 2, successes: 2.5 },
      { method: 'proportion', n: 2, successes: 3 },
      { method: 'pearson', n: 2, r },
      { method: 'pearson', n: 5, r: -1.01 },
      { method: 'anova', groups: [a] },
      { method: 'anova', groups: [zero, zero] },
      { method: 'welchAnova', groups: [a, zero] },
      { method: 'other' },
    ])
      expect(() => Reflect.apply(analyze, null, [input])).toThrow()
  })
})
