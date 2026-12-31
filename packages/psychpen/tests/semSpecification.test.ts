import { expect, it } from 'vite-plus/test'

import { implied } from '../src/core/latent/model.ts'
import { compile, specification } from '../src/core/latent/specification.ts'

const sample = {
  n: 125,
  cov: [
    [4, 1, 1, 0],
    [1, 4, 1, 0],
    [1, 1, 4, 0],
    [0, 0, 0, 2],
  ],
  mean: [0, 0, 0, 0],
  cuts: [],
}
it('keeps original-unit starts, including a later explicit start for a shared label', () => {
  const spec = specification({
    factors: { F: ['a', 'b', 'c'] },
    terms: [
      { lhs: 'F', op: '=~', rhs: 'b', label: '共同' },
      { lhs: 'F', op: '=~', rhs: 'c', label: '共同', start: 0.625 },
      { lhs: 'd', op: '~', rhs: 'F', fixed: 2 },
      { lhs: 'F', op: '~~', rhs: 'F', fixed: 3 },
      { lhs: 'd', op: '~~', rhs: 'd', start: 0.25 },
    ],
  })
  const { design } = compile(spec, ['a', 'b', 'c', 'd'], sample)
  const group = design.groups[0]
  expect(group.loadings.map((t) => t.id)).toEqual([-1, 0, 0])
  expect(design.initial[0]).toBe(0.625)
  const { cov } = implied(group, design.initial)
  expect(cov[1][3]).toBe(3.75)
  expect(cov[3][3]).toBe(12.25)
})
it('checks operators, contradictory constraints, cycles and ordinal identification settings', () => {
  const path = { lhs: 'b', op: '~', rhs: 'a' } as const
  for (const model of [
    { terms: [{ ...path, fixed: 1, start: 2 }] },
    { terms: [{ ...path, label: 'a + b' }] },
    {
      terms: [
        { ...path, label: 'a', start: 1 },
        { ...path, lhs: 'c', label: 'a', start: 2 },
      ],
    },
    { terms: [path, { ...path, lhs: 'a', rhs: 'b' }] },
    {
      terms: [
        { lhs: 'a', op: '~~', rhs: 'b' },
        { lhs: 'b', op: '~~', rhs: 'a' },
      ],
    },
    { terms: [{ lhs: 'a', op: '|', rhs: 't1' }] },
    { estimator: 'WLSMV', terms: [{ lhs: 'a', op: '~~', rhs: 'a' }] },
    { terms: [{ ...path, op: '~1' }] },
    { terms: [{ ...path, op: '~', free: false }] },
    { meanStructure: false, terms: [{ lhs: 'a', op: '~1' }] },
    { terms: [{ lhs: 'F', op: '~', rhs: 'a' }] },
  ] as const)
    expect(() =>
      compile(
        specification({ factors: { F: ['a', 'b', 'c'] }, ...model }),
        ['a', 'b', 'c', 'd'],
        sample,
      ),
    ).toThrow()
})
