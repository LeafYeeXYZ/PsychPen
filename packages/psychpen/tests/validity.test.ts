import { fitMeasurement, type MeasurementOptions, type SemMoments } from 'psychpen'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { measurementPlan } from '../src/core/latent/measurement.ts'
import * as jobs from '../src/core/parallel/jobs.ts'
import { processor } from '../src/core/parallel/processor.ts'
import { normalSampler } from '../src/core/random.ts'
import ref from './precision/validity.json'

const variables = 'abcdefghi'.split('')
const [A, B, C] = [0, 3, 6].map((i) => variables.slice(i, i + 3))
const factors = { A, B, C }
const group = (i: number) => Math.floor(i / 3)
const s = [5, 3, 6, 4, 6, 3, 3, 5, 6].map((v) => v / 8)
const g = [5, 7, 4, 7, 5, 6, 6, 7, 3].map((v) => v / 8)
const error = [3, 5, 4, 4, 3, 5, 6, 3, 5].map((v) => v / 8)

function moments(signal: (i: number, j: number) => number): SemMoments {
  return {
    n: 512,
    divisor: 'n',
    variables,
    covariance: s.map((_, i) => s.map((_v, j) => signal(i, j) + (i === j ? error[i] : 0))),
  }
}

const bifactor = moments((i, j) => g[i] * g[j] + (group(i) === group(j) ? s[i] * s[j] : 0))

function check(actual: (number | undefined)[] | undefined, expected: number[]) {
  expect(actual).toHaveLength(expected.length)
  expected.forEach((v, i) => {
    const value = actual?.[i] ?? NaN
    expect(Math.abs(value - v) / Math.max(1, Math.abs(v))).toBeLessThanOrEqual(1e-12)
  })
}

it('partitions bifactor variance on raw and standardized scales against exact population moments', () => {
  const { validity: q } = fitMeasurement(bifactor, {
    kind: 'bifactor',
    estimator: 'ML',
    factors,
    general: 'Common',
  })
  if (!q?.general) throw Error('Missing general factor')
  const { general, factors: specific, total } = q
  expect(general.name).toBe('Common')
  check(
    [...specific, general].map((v) => v.fd),
    ref.fd,
  )
  check(
    [...specific, general].map((v) => v.h),
    ref.h,
  )
  check(
    [...specific, total].map((v) => v.cr),
    ref.cr,
  )
  check(
    [...specific, total].map((v) => v.rawCr),
    ref.rawCr,
  )
  check([...specific.map((v) => v.omegaHS), general.omegaH], ref.omega)
  check([...specific.map((v) => v.rawOmegaHS), general.rawOmegaH], ref.rawOmega)
  check(
    general.items?.map((v) => v.iecv),
    ref.iecv,
  )
  check([general.ecv, general.puc], [...ref.ecv, ...ref.puc])
  expect(q.htmt).toEqual([])
  expect(specific[0].ave).toBeUndefined()
})

it('uses total first-order variances and preserves the same composite across equivalent CFA models', () => {
  const paths = [0.5, 0.75, 0.625]
  const sample = moments(
    (i, j) => s[i] * s[j] * (Number(group(i) === group(j)) + paths[group(i)] * paths[group(j)]),
  )
  const fit = (kind: 'secondOrder' | 'cfa') =>
    fitMeasurement(sample, { kind, estimator: 'ML', factors }).validity
  const higher = fit('secondOrder')
  const first = fit('cfa')
  if (!higher?.general || !first) throw Error('Missing first-order estimates')
  check([higher.general.h], [77 / 141])
  check([higher.total.cr, higher.total.rawCr], [first.total.cr, first.total.rawCr ?? NaN])
  for (const [i, row] of higher.factors.entries()) {
    const other = first.factors[i]
    check([row.cr, row.ave, row.fd], [other.cr, other.ave ?? NaN, other.fd])
  }
})

it('includes correlated errors in the denominator and omits the simple H and PUC formulas', () => {
  const sample = moments(
    (i, j) =>
      g[i] * g[j] +
      (group(i) === group(j) ? s[i] * s[j] : 0) +
      (i + j === 3 && i * j === 0 ? 0.125 : 0),
  )
  const { validity } = fitMeasurement(sample, {
    kind: 'bifactor',
    factors,
    estimator: 'ML',
    residuals: [['a', 'd']],
  })
  const variance = sample.covariance.flat().reduce((a, b) => a + b)
  check([validity?.total.rawCr], [1 - (error.reduce((a, b) => a + b) + 0.25) / variance])
  expect(validity?.general?.h).toBeUndefined()
  expect(validity?.general?.puc).toBeUndefined()
})

it('excludes method variance from the trait signal and suppresses simple-structure statistics', () => {
  const sample = moments(
    (i, j) =>
      g[i] * g[j] * (group(i) === group(j) ? 1 : 0.25) +
      (i % 3 === 0 && j % 3 === 0 ? s[i] * s[j] : 0),
  )
  const { validity } = fitMeasurement(sample, {
    kind: 'method',
    factors,
    estimator: 'ML',
    methods: { M: ['a', 'd', 'g'] },
  })
  const variance = sample.covariance.flat().reduce((a, b) => a + b)
  const nuisance = (s[0] + s[3] + s[6]) ** 2 + error.reduce((a, b) => a + b)
  check([validity?.total.rawCr], [1 - nuisance / variance])
  expect(validity?.htmt).toEqual([])
  expect(validity?.factors[0].ave).toBeUndefined()
  expect(validity?.factors[0].h).toBeUndefined()
})

const rows = Array.from({ length: 256 }, (_, i) => {
  const [u, a, b, c, v, d, e, f] = Array.from({ length: 8 }, (_v, j) => 2 * ((i >> j) & 1) - 1)
  const w = u + 2 * v
  return {
    a: 3 * u + 2 * a,
    b: 4 * u + 3 * b,
    c: 5 * u + 4 * c,
    d: 4 * w + 6 * d,
    e: 3 * w + 5 * e,
    f: 4 * w + 7 * f,
  }
})
const options: MeasurementOptions = {
  kind: 'cfa',
  factors: { A, B },
  estimator: 'ML',
  bootstrap: 100,
}
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('matches fixed R samples and exact three-indicator CR and AVE percentile endpoints', () => {
  const { validity } = fitMeasurement([{ a: null }, ...rows], { ...options, factors: { A } })
  expect(validity?.bootstrap?.used).toBe(100)
  check(validity?.total.crCI, ref.crCI)
  check(validity?.factors[0].crCI, ref.crCI)
  check(validity?.factors[0].aveCI, ref.aveCI)
})

it('matches fixed-index HTMT intervals across serial, out-of-order and lost Worker replies', () => {
  vi.stubGlobal('WebAssembly', undefined)
  const expected = fitMeasurement(rows, options)
  vi.unstubAllGlobals()
  expect(expected.validity?.bootstrap?.used).toBe(100)
  check(expected.validity?.htmt[0].ci, ref.htmtCI)
  vi.spyOn(jobs, 'threads').mockReturnValue(3)
  const plan = measurementPlan(rows, options)
  const phase = plan.next()
  if (phase.done) throw Error('Missing validity phase')
  const { model, next } = phase.value
  expect(model.kind).toBe('validity')
  const solve = processor()
  const replies: (() => void)[] = []
  for (let task = next(); task; task = next()) {
    const { input, finish } = task
    const result = solve({ model: replies.length ? undefined : structuredClone(model), input })
    const drop = replies.length === 1
    replies.push(() => finish(drop ? null : result))
  }
  expect(replies.length).toBeGreaterThan(2)
  for (const reply of replies.toReversed()) reply()
  expect(plan.next()).toEqual({ done: true, value: expected })
})

it('reports latent-response reliability and discards draws losing a rare response category', () => {
  const { draw } = normalSampler(655)
  const ordinal = Array.from({ length: 240 }, (_, i) => {
    const z = draw()
    return {
      a: i === 0 ? 2 : Number(z + draw() > 0),
      b: Number(z + draw() > 0),
      c: Number(z + draw() > 0),
    }
  })
  const { validity } = fitMeasurement(ordinal, { ...options, estimator: 'WLSMV', factors: { A } })
  const boot = validity?.bootstrap
  if (!boot) throw Error('Missing bootstrap')
  expect(boot.failed.categories).toBeGreaterThan(10)
  expect(boot.used + Object.values(boot.failed).reduce((a, b) => a + b)).toBe(100)
  expect(validity?.total.rawCr).toBeUndefined()
  expect(validity?.total.crCI).toBeUndefined()
})

it('rejects invalid bootstrap settings and covariance-only resampling', () => {
  for (const bootstrap of [-1, 1, 99, 100.5, 10001, NaN])
    expect(() => fitMeasurement(rows, { ...options, bootstrap })).toThrow()
  for (const seed of [-1, 0.5, NaN, 2147483648])
    expect(() => fitMeasurement(rows, { ...options, seed })).toThrow()
  expect(() => fitMeasurement(bifactor, { ...options, kind: 'bifactor', factors })).toThrow()
})

it('excludes correlated method variance in an MTMM total', () => {
  const trait = [11, 9, 12, 10, 12, 9, 11, 13, 10].map((v) => v / 16)
  const method = [5, 7, 4, 8, 6, 5, 4, 7, 6].map((v) => v / 16)
  const signal = (i: number, j: number) => trait[i] * trait[j] * (group(i) === group(j) ? 1 : 0.25)
  const sample = moments(
    (i, j) => signal(i, j) + method[i] * method[j] * (i % 3 === j % 3 ? 1 : 0.125),
  )
  const { validity } = fitMeasurement(sample, {
    kind: 'mtmm',
    estimator: 'ML',
    factors,
    methods: { U: ['a', 'd', 'g'], V: ['b', 'e', 'h'], W: ['c', 'f', 'i'] },
  })
  let numerator = 0
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) numerator += signal(i, j)
  check([validity?.total.rawCr], [numerator / sample.covariance.flat().reduce((x, y) => x + y)])
  expect(validity?.factors.map((v) => v.name)).toEqual(['A', 'B', 'C'])
})

it('withholds indices for a Heywood solution', () => {
  const covariance = [
    [1, 0.65, 0.7],
    [0.65, 1, 0.32],
    [0.7, 0.32, 1],
  ]
  const fit = fitMeasurement(
    { n: 512, variables: A, divisor: 'n', covariance },
    { kind: 'cfa', estimator: 'ML', factors: { A } },
  )
  expect(fit.fit.diagnostics.heywood).toContain('a')
  expect(fit.validity).toBeUndefined()
})
