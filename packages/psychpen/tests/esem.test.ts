import { fitEsem, type EsemOptions } from 'psychpen'
import { expect, it } from 'vite-plus/test'

import reference from './latent/esem.json'

const items = 'abcdefgh'.split('')
const outcome = 'y'
const variables = [...items, outcome]
function moments(pattern: number[][]) {
  const covariance = pattern.map((row, i) =>
    pattern.map((col, j) => Number(i === j) + row.reduce((sum, v, k) => sum + v * col[k], 0) / 64),
  )
  return { variables, covariance, n: 512, divisor: 'n' as const }
}

for (const { pattern, estimate, ml, mlr } of reference.cases) {
  const factors = pattern[0].length
  const rotation = factors === 2 ? 'varimax' : 'biquartimin'
  const options: EsemOptions = { items, factors, outcome, rotation, estimator: 'ML' }
  const rows = Array.from({ length: 512 }, (_, r) => {
    const signs = reference.codes.map((code) =>
      (r & code).toString(2).split('1').length % 2 === 1 ? 1 : -1,
    )
    return Object.fromEntries(
      pattern.map((row, i) => [
        variables[i],
        row.reduce((s, v, j) => s + (v * signs[j]) / 8, signs[factors + i]),
      ]),
    )
  })
  it(`matches the bordered-information reference for ${rotation} after rotating slopes and loadings`, () => {
    const sample = moments(pattern)
    const fitted = fitEsem(sample, options)
    expect(fitted).toStrictEqual(fitEsem(rows, options))
    const robust = fitEsem([...rows, { y: null }], { items, factors, outcome, rotation })
    expect(robust.estimator).toBe('MLR')
    for (const result of [fitted, robust]) {
      expect(result.n).toBe(512)
      expect(result.fit.df).toBe(factors === 2 ? 19 : 12)
      expect(result.fit.chi).toBeLessThan(1e-12)
      expect(result.diagnostics).toMatchObject({ proper: true, identified: true, heywood: [] })
      expect(result.diagnostics).not.toHaveProperty('modifications')
      expect(result.factors).toEqual(factors === 2 ? ['F1', 'F2'] : ['G', 'S1', 'S2'])
      const params = result.factors
        .flatMap((factor) =>
          result.parameters.filter(
            (t) => (t.lhs === factor && t.op === '=~') || (t.rhs === factor && t.op === '~'),
          ),
        )
        .concat(result.parameters.filter((t) => t.op === '~~' && !t.fixed))
      const se = result.estimator === 'ML' ? ml : mlr
      expect(params).toHaveLength(estimate.length)
      for (const [i, param] of params.entries()) {
        expect(param.fixed).toBe(false)
        expect(Math.abs(param.estimate - estimate[i])).toBeLessThan(1e-12)
        expect(Math.abs(param.se - se[i])).toBeLessThan(1e-12)
        expect(param.lower).toBeLessThan(param.estimate)
        expect(param.upper).toBeGreaterThan(param.estimate)
      }
      for (const v of result.diagnostics.residuals.flat()) expect(Math.abs(v)).toBeLessThan(1e-12)
    }
  })

  it(`keeps ${rotation} estimates and SEs under reordered indicators and different outcome units`, () => {
    const result = fitEsem(
      rows.map((row) => ({ ...row, y: row.y * 2 })),
      { ...options, items: items.toReversed() },
    )
    const first = fitEsem(rows, options)
    for (const param of result.parameters.filter((t) => !t.fixed)) {
      const base = first.parameters.find(
        (t) => t.lhs === param.lhs && t.rhs === param.rhs && t.op === param.op,
      )
      if (!base) throw new Error('Missing parameter')
      const scale = param.lhs === outcome ? (param.op === '~' ? 2 : 4) : 1
      expect(Math.abs(param.estimate - base.estimate * scale)).toBeLessThan(1e-12)
      expect(Math.abs(param.se - base.se * scale)).toBeLessThan(1e-12)
    }
  })
}

it('re-estimates the measurement block when the structural outcome adds information', () => {
  const sample = moments(reference.cases[0].pattern)
  sample.covariance[8][0] += 0.25
  sample.covariance[0][8] += 0.25
  const options: EsemOptions = { items, factors: 2, estimator: 'ML' }
  const measurement = fitEsem(
    {
      ...sample,
      variables: items,
      covariance: sample.covariance.slice(0, 8).map((row) => row.slice(0, 8)),
    },
    options,
  )
  const joint = fitEsem(sample, { ...options, outcome })
  expect(measurement.outcome).toBeUndefined()
  expect(measurement.fit.df).toBe(13)
  expect(joint.fit.chi).toBeGreaterThan(1)
  expect(
    Math.abs(joint.parameters[0].estimate - measurement.parameters[0].estimate),
  ).toBeGreaterThan(0.01)
  const slopes = joint.parameters.filter((t) => t.op === '~')
  for (const [i, item] of items.entries()) {
    const implied = slopes.reduce(
      (s, t) =>
        s +
        t.estimate *
          (joint.parameters.find((v) => v.op === '=~' && v.lhs === t.rhs && v.rhs === item)
            ?.estimate ?? NaN),
      0,
    )
    expect(Math.abs(implied - joint.diagnostics.implied[i][8])).toBeLessThan(1e-12)
  }
})

it('rejects unidentified and incompatible ESEM specifications', () => {
  const sample = moments(reference.cases[0].pattern)
  const valid: EsemOptions = { items, factors: 2, outcome, estimator: 'ML' }
  for (const overrides of [
    { factors: 1 },
    { factors: 5 },
    { rotation: 'biquartimin' },
    { outcome: 'a' },
    { outcome: '' },
    { items: ['a', 'a', ...items.slice(2)] },
    { estimator: 'MLR' },
    { estimator: 'WLSMV' },
    { rotation: 'geomin' },
    { scaling: 'marker' },
  ]) {
    const input = Object.assign({}, valid, overrides)
    expect(() => fitEsem(sample, input)).toThrow()
  }
  const independent = variables.map((_, i) => variables.map((_name, j) => Number(i === j)))
  expect(() => fitEsem({ ...sample, covariance: independent }, valid)).toThrow()
})
