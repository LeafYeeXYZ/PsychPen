import { expect, it } from 'vite-plus/test'

import { inference, interval, validLabel } from '../src/core/latent/expressions.ts'
import { design } from '../src/core/latent/model.ts'
import type { ModelFit } from '../src/core/latent/normal.ts'

const model = design(
  { kind: 'cfa', groups: [], sizes: [], estimator: 'ML', fiml: false, compare: false, steps: [] },
  [
    {
      n: 20,
      mean: [0, 0],
      cov: [
        [2, 0],
        [0, 3],
      ],
      cuts: [],
    },
  ],
  0,
)
for (const term of model.groups[0].parameters)
  if (term.id >= 0) term.label = ['a', '系数_2'][term.id]
const fit: ModelFit = {
  model,
  x: [2, 3],
  vcov: [
    [0.25, -0.125],
    [-0.125, 0.5625],
  ],
  fits: [],
  stats: [],
  test: { chi: 0, df: 1, raw: 0, scale: 1 },
  proper: true,
}

it('propagates the full covariance through products, repeated labels and ratios', () => {
  const { defined, wald } = inference(
    fit,
    {
      乘积: 'a * 系数_2',
      ratio: '-(乘积 - a*a) / (系数_2 + a) + 5e-1',
    },
    ['乘积 - 5', 'a - 系数_2'],
  )
  // mpmath, 100 and 150 digits, with independent partial derivatives via mp.diff.
  const reference = [
    [
      6, 1.7320508075688772, 3.4641016151377544, 0.0005320055051392497, 2.6052427977714845,
      9.394757202228515,
    ],
    [
      0.1, 0.31559467676119, 0.31686212526223895, 0.7513482219227448, -0.5185542001644924,
      0.7185542001644925,
    ],
  ]
  expect(defined.map((t) => t.name)).toEqual(['乘积', 'ratio'])
  for (const [i, { estimate, se, z, p, lower, upper }] of defined.entries()) {
    for (const [j, value] of [estimate, se, z, p, lower, upper].entries())
      expect(Math.abs(value / reference[i][j] - 1)).toBeLessThan(1e-12)
  }
  expect(wald?.df).toBe(2)
  expect(wald?.chi).toBeCloseTo(1.14, 12)
  expect(wald?.p).toBeCloseTo(0.5655254386995371, 12)
})

it('agrees with the squared z test for a single nonlinear restriction', () => {
  const {
    defined: [t],
    wald,
  } = inference(fit, { effect: ' -a * +系数_2 / 2 / .5 ' }, ['effect'])
  expect(t.estimate).toBe(-6)
  expect(wald?.df).toBe(1)
  expect(wald?.chi).toBeCloseTo(t.z ** 2, 12)
  expect(wald?.p).toBeCloseTo(t.p, 15)
  expect(inference(fit)).toEqual({ defined: [], wald: undefined })
})

it('does not report normal inference when the gradient vanishes or the parameter is fixed', () => {
  const {
    defined: [result],
  } = inference(fit, { square: '(a - 2)*(a - 2)' })
  expect(result).toMatchObject({ estimate: 0, se: 0, z: NaN, p: NaN, lower: NaN, upper: NaN })
  expect(interval(1, NaN)).toEqual({ estimate: 1, se: NaN, z: NaN, p: NaN, lower: NaN, upper: NaN })
})

it('keeps small nonconstant estimates and scale-invariant Wald and delta tests', () => {
  const near = inference(fit, { difference: 'a-1.9999999999999998' }).defined[0]
  expect(near.estimate).toBe(Number.EPSILON)
  expect(near.se).toBe(0.5)
  for (const multiplier of [1e-200, 1e200, Number.EPSILON]) {
    const source = multiplier === Number.EPSILON ? '(1.0000000000000002-1)*a' : `${multiplier}*a`
    const {
      defined: [effect],
      wald,
    } = inference(fit, { effect: source }, ['effect'])
    expect(effect.estimate).toBe(2 * multiplier)
    expect(effect.se).toBe(0.5 * multiplier)
    expect(effect.z).toBe(4)
    expect(wald?.chi).toBe(16)
  }
})

it('rejects invalid expressions, undefined labels and singular Wald hypotheses', () => {
  for (const label of ['a b', '', '1a', 'a/b', 'a-b', null, 1])
    expect(validLabel(label)).toBe(false)
  expect(validLabel('_中介1')).toBe(true)
  for (const source of [
    '',
    'a a',
    'a+',
    'a(',
    '(a',
    'a)',
    '()',
    'a/0',
    '1e999',
    '1e300*1e300',
    'a^2',
    'foo',
    'sin(a)',
    'a[0]',
    'a.b',
    'constructor',
    '__proto__',
    'a;throw',
    '-'.repeat(200) + 'a',
  ]) {
    expect(() => inference(fit, { bad: source })).toThrow(RangeError)
  }
  expect(() => inference(fit, { a: 'a' })).toThrow(RangeError)
  expect(() => inference(fit, { 'bad name': 'a' })).toThrow(RangeError)
  for (const restrictions of [
    ['a', 'a*2'],
    ['a', '系数_2', 'a+系数_2'],
    ['a-a'],
    ['5'],
    ['unknown'],
  ])
    expect(() => inference(fit, {}, restrictions)).toThrow(RangeError)
})
