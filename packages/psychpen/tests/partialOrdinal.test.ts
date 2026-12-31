import { cfa } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

import reference from './precision/partialOrdinal.json'

it('matches the projected WLSMV tests and latent mean uncertainty for a released cut', () => {
  // The four categories of C have probabilities 3/12, 4/12, 2/12, 3/12.
  // Reflecting all items changes only its middle marginal threshold.
  const levels = [0, 1, 2, 3]
  const rows = []
  for (const a of levels)
    for (const b of levels)
      for (const c of levels) {
        const [x, y, z] = [a, b, c].map((v) => (v < 2 ? -1 : 1))
        const count = 3 + [0, 1, -1, 0][c] + x * y + y * z + z * x
        for (let k = 0; k < count; k++)
          rows.push({ group: 'A', a, b, c }, { group: 'B', a: 3 - a, b: 3 - b, c: 3 - c })
      }
  const spec = { factors: { F: ['a', 'b', 'c'] }, group: 'group', estimator: 'WLSMV' } as const
  const fit = cfa(rows, {
    ...spec,
    release: [{ group: 'B', item: 'c', parameter: 'threshold', threshold: 2 }],
  })
  expect(fit.groups.map((g) => g.n)).toEqual([192, 192])
  expect(fit.invariance.map((s) => [s.fit.df, s.difference.df])).toEqual([
    [2, 2],
    [4, 2],
    [6, 2],
    [9, 3],
  ])
  const [pair] = fit.pairwiseMeans
  expect(pair.level).toBe('partialScalar')
  expect(Math.abs(pair.estimate)).toBeLessThan(1e-12)
  const actual = [
    ...fit.invariance.flatMap((s) => [s.fit.chiSquare, s.difference.chiSquare]),
    pair.se,
    pair.ci[1],
  ]
  expect(actual).toHaveLength(reference.length)
  reference.forEach((target, i) => {
    expect(Math.abs(actual[i] - target)).toBeLessThanOrEqual(1e-12)
  })
  expect(cfa(rows, spec).invariance[0].fit.chiSquare).toBeGreaterThan(10)
})
