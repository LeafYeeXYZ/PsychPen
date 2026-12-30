import { readFileSync } from 'node:fs'

import {
  cfa,
  sem,
  spearman,
  pearson,
  linearRegression,
  logisticRegression,
  partialCorrelation,
  frequencies,
  fisherExact,
  chiSquare,
  mcnemar,
  oneSampleTTest,
  efa,
  latentProfiles,
  power,
  multipleMediation,
  mediation,
  linearMixedModel,
  describe as summarize,
} from 'psychpen'
import { LinearRegressionStandard } from 'psychpen/regression'
import { cfa as confirmatory } from 'psychpen/sem'
import { describe, it, expect } from 'vite-plus/test'

import { practiceCsv } from './fixtures/practice'

function data(name: string) {
  const csv =
    name === 'practice' ? practiceCsv() : readFileSync('tests/fixtures/' + name + '.csv', 'utf8')
  return csv
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((row) => row.split(','))
}
const practice = data('practice')
const col = (i: number) => practice.map((row) => Number(row[i]))
const x = col(6),
  m = col(7),
  w = col(8),
  y = col(9)
const factors = { motivation: ['M1', 'M2', 'M3', 'M4'], efficacy: ['E1', 'E2', 'E3', 'E4'] }
const indicators = Object.values(factors).flat()
const items = indicators.map((_, i) => col(16 + i))
const rows = practice.map((row, i) => ({
  x: x[i],
  m: m[i],
  w: w[i],
  y: y[i],
  g: row[2],
  ...Object.fromEntries(indicators.map((key, j) => [key, items[j][i]])),
}))
const equations = { m: ['x'], y: ['x', 'm'] }

describe('public statistics API', () => {
  it('uses the same exports from the entry point and family modules', () => {
    expect(cfa).toBe(confirmatory)
    const a = [1, 2, 3, 4, 5],
      b = [1, 3, 2, 5, 4]
    expect(spearman(a, b).rho).toBeCloseTo(0.8, 14)
    expect(pearson(a, b).r).toBeCloseTo(0.8, 14)
    const { coefficients, r2 } = linearRegression(a, b)
    expect(coefficients[0]).toBeCloseTo(0.6, 14)
    expect(coefficients[1]).toBeCloseTo(0.8, 14)
    expect(r2).toBeCloseTo(0.64, 14)
    expect(summarize(b)).toMatchObject({ n: 5, median: 3, q1: 2, q3: 4, variance: 2.5 })
    expect(b).toEqual([1, 3, 2, 5, 4])
  })
  it('fits predictor columns directly and constructs equivalent rows for diagnostics', () => {
    const iv = x.map((value, i) => [value, m[i], w[i]])
    const baseline = new LinearRegressionStandard(iv, y)
    const model = linearRegression([x, m, w], y)
    expect(model.coefficients).toEqual(baseline.coefficients)
    expect(model.standardErrors).toEqual(baseline.standardErrors)
    expect(model.diagnostics()).toEqual(baseline.diagnostics())
    expect(model.iv).toEqual(iv)
    expect(model.calc(iv[8])).toBe(baseline.calc(iv[8]))
  })
  it('distinguishes missing inputs, invalid counts and zero discordance', () => {
    expect(() => pearson(x, y.slice(1))).toThrow()
    expect(() => spearman([NaN, 1, 2], [2, 3, 1])).toThrow()
    expect(() => partialCorrelation(x, y, [])).toThrow()
    expect(() => oneSampleTTest(x, { alpha: 2 })).toThrow()
    expect(() =>
      chiSquare([
        [2, 1],
        [0, 0],
      ]),
    ).toThrow()
    expect(() =>
      fisherExact([
        [2, 3, 4],
        [3, 4, 5],
      ]),
    ).toThrow()
    expect(
      fisherExact([
        [2, 3],
        [4, 5],
      ]),
    ).toBe(
      chiSquare([
        [2, 3],
        [4, 5],
      ]).association?.fisherP,
    )
    // @ts-expect-error JavaScript callers also need a clear runtime error for invalid tails.
    expect(() => oneSampleTTest(x, { alternative: 'invalid' })).toThrow()
    expect(() => mcnemar(-1, 3)).toThrow()
    expect(mcnemar(0, 0)).toBeNull()
    expect([...frequencies(['b', 'a', 'b'], [2, 2, 4])]).toEqual([
      ['b', 6],
      ['a', 2],
    ])
  })
  it('keeps predictor order and intercepts across the logit families', async () => {
    const binary = await logisticRegression([col(3), x], col(11))
    expect(binary.coefficients.map((c) => c.predictor)).toEqual([undefined, 0, 1])
    expect(binary.coefficients[0].level).toBe(1)
    const grades = practice.map((r) => r[1])
    const levels = ['高一', '高二', '高三']
    const ordinal = await logisticRegression([x, m], grades, { kind: 'ordinal', levels })
    expect(ordinal.coefficients.map((c) => c.term)).toEqual([
      'slope',
      'slope',
      'threshold',
      'threshold',
    ])
    expect(ordinal.coefficients.slice(2).map((c) => c.cut)).toEqual(levels.slice(0, 2))
    const multi = await logisticRegression(x, grades, { kind: 'multinomial', levels })
    expect(multi.coefficients.map((c) => c.level)).toEqual([
      levels[1],
      levels[1],
      levels[2],
      levels[2],
    ])
    await expect(logisticRegression(x, grades, { levels: ['高一', '高二'] })).rejects.toThrow()
  })
  it('returns only factor loadings in the loading matrix', () => {
    const result = efa(items, { factors: 2 })
    expect(result.loadings).toHaveLength(8)
    for (const [i, loadings] of result.loadings.entries()) {
      expect(loadings).toHaveLength(2)
      expect(loadings).toEqual(result.items[i].slice(3))
    }
    expect(result.loadings[0][0]).toBeCloseTo(0.643845, 5)
  })
  it.each(['ML', 'MLR'] as const)(
    'matches lavaan %s with and without item intercepts',
    (estimator) => {
      const options = { factors, estimator, compare: true }
      const plain = cfa(rows, options)
      const means = cfa(rows, { ...options, meanStructure: true })
      expect(plain.fit).toEqual(cfa(rows, { ...options, meanStructure: false }).fit)
      // lavaan 0.7-4, tests/fixtures/practice.ts, two correlated factors with four indicators each.
      expect(plain.fit.df).toBe(19)
      expect(plain.fit.srmr).toBeCloseTo(0.038948707, 6)
      expect(plain.fit.aic).toBeCloseTo(5118.583065, 5)
      expect(plain.fit.bic).toBeCloseTo(5177.753927, 5)
      expect(plain.fit.chiSquare).toBeCloseTo(estimator === 'ML' ? 18.07823044 : 18.23660661, 4)
      expect(means.fit.srmr).toBeCloseTo(0.035230431, 6)
      expect(means.fit.aic).toBeCloseTo(5134.583065, 5)
      expect(means.fit.bic).toBeCloseTo(5221.599038, 5)
      expect(means.fit.df).toBe(plain.fit.df)
      expect(means.fit.chiSquare).toBeCloseTo(plain.fit.chiSquare, 7)
      if (!means.singleFactor || !plain.singleFactor) throw new Error('Missing one-factor fit')
      expect(means.singleFactor.aic - plain.singleFactor.aic).toBeCloseTo(16, 7)
      for (const [i, loading] of means.loadings.entries()) {
        expect(loading.estimate).toBeCloseTo(plain.loadings[i].estimate, 7)
        expect(loading.se).toBeCloseTo(plain.loadings[i].se, 7)
      }
    },
  )
  it('keeps item intercepts for FIML and multigroup CFA and thresholds for WLSMV', () => {
    for (const options of [
      { missing: 'fiml' },
      { group: 'g', invariance: 'configural' },
    ] as const) {
      const auto = cfa(rows, { factors, ...options })
      expect(auto.fit).toEqual(cfa(rows, { factors, ...options, meanStructure: true }).fit)
      expect(() => cfa(rows, { factors, ...options, meanStructure: false })).toThrow()
    }
    expect(() => cfa(rows, { factors, estimator: 'WLSMV', meanStructure: true })).toThrow()
  })
  it('matches marker labels and preserves missing data for FIML', () => {
    const c = cfa(rows, { factors, estimator: 'MLR' })
    expect(c.n).toBe(240)
    expect(c.fit).toMatchObject({ df: 19, proper: true, converged: true })
    expect(c.loadings.map((v) => v.item)).toEqual(indicators)
    expect(c.loadings[4]).toMatchObject({ factor: 'efficacy', item: 'E1', estimate: 1 })
    expect(c.quality.map((v) => v.factor)).toEqual(Object.keys(factors))
    const incomplete = rows.map((r, i) => (i === 2 ? { ...r, M1: null } : r))
    expect(cfa(incomplete, { factors }).n).toBe(239)
    expect(cfa(incomplete, { factors, missing: 'fiml' }).n).toBe(240)
    expect(() => cfa(rows, { factors, estimator: 'WLSMV', missing: 'fiml' })).toThrow()
  })
  it('indexes all bootstrap paths and products with stable machine-readable kinds', () => {
    const opts = { equations, estimator: 'ML', bootstrap: 100, seed: 42 } as const
    const result = sem(rows, opts)
    const effects = result.bootstrap?.effects
    expect(effects?.map((v) => v.kind)).toEqual(['path', 'path', 'path', 'indirect', 'total'])
    expect(effects?.map((v) => v.nodes)).toEqual([
      ['x', 'm'],
      ['x', 'y'],
      ['m', 'y'],
      ['x', 'm', 'y'],
      ['x', 'y'],
    ])
    expect(result.bootstrap?.used).toBe(100)
    expect(result.bootstrap).toEqual(sem(rows, opts).bootstrap)
    const simple = mediation(x, m, y)
    expect(result.effects[0].estimate).toBeCloseTo(simple.indirect, 8)
    expect(result.effects[1].estimate).toBeCloseTo(simple.total, 8)
    const byGroup = sem(rows, { equations, group: 'g' })
    expect(byGroup.differences.map((v) => [v.from, v.to])).toEqual([
      ['x', 'm'],
      ['x', 'y'],
      ['m', 'y'],
    ])
  })
  it('preserves the direction of pairwise mediation contrasts', () => {
    const { estimates, differences } = multipleMediation(x, [m, w], y, {
      group: rows.map((r) => r.g),
      bootstrap: 100,
    })
    expect(differences[0].first).toBe(estimates[0].group)
    expect(differences[0].second).toBe(estimates[1].group)
    expect(differences[0].total.estimate).toBeCloseTo(
      estimates[0].total.estimate - estimates[1].total.estimate,
      12,
    )
    expect(differences[0].indirect[0].route).toEqual([0, 1, 3])
  })
  it('keeps posterior columns in displayed class order', () => {
    const profiles = data('profiles')
    const model = latentProfiles(
      [1, 2].map((i) => profiles.map((r) => Number(r[i]))),
      { maxClasses: 3, selected: 3, starts: 5 },
    )
    expect(model.classes).toBe(3)
    for (const [i, row] of model.posterior.entries()) {
      expect(row.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10)
      expect(row.indexOf(Math.max(...row)) + 1).toBe(model.membership[i])
    }
  })
  it('maps fixed effects and residual variance to the fitted model', () => {
    const mixed = data('mixed'),
      column = (i: number) => mixed.map((r) => Number(r[i]))
    const result = linearMixedModel(column(4), column(0), { fixed: [column(3)] })
    expect(result.groups).toBe(36)
    expect(result.fixed[1].estimate).toBeCloseTo(0.6025134, 6)
    expect(result.components.residualVariance).toBeGreaterThan(0)
    expect(result.tests).toHaveLength(1)
    expect(result.tests[0].f).toBeCloseTo(result.fixed[1].t ** 2, 6)
  })
  it('solves for the minimum integer sample size', async () => {
    const result = await power({
      kind: 'correlation',
      mode: 'size',
      effect: 0.3,
      target: 0.8,
      alpha: 0.05,
    })
    expect(result.n).toBe(85)
    expect(result.power).toBeGreaterThanOrEqual(0.8)
  })
})
