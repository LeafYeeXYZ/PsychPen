import { latentModel, prepareSem, sem, type SEMOptions } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

const ordered = { estimator: 'WLSMV', orderedOutcomes: ['y'] } as const
const binary = { ...ordered, equations: { y: ['x'] } }
const latent = {
  ...ordered,
  factors: { F: ['a', 'b', 'c'] },
  equations: { y: ['F'] },
  group: 'g',
}
const levels = [-1, 0, 1]
const observed = [-1, 1].flatMap((g) =>
  levels.flatMap((x) =>
    Array.from({ length: 100 }, (_, i) => ({ x, y: Number(i < 50 + 20 * x * g), g })),
  ),
)
function sample(categories = levels) {
  const rows = []
  for (const g of [-1, 1])
    for (const a of categories)
      for (const b of categories)
        for (const c of categories)
          for (const y of categories) {
            const n = 16 + 3 * (a * b + a * c + b * c) + 2 * g * y * (a + b + c)
            for (let i = 0; i < n; i++) rows.push({ g, a, b, c, y })
          }
  return rows
}

// Independent reference values from precision/ordinalSem.py.
function precise(actual: number, reference: number) {
  expect(Math.abs(actual - reference) / Math.max(1, Math.abs(reference))).toBeLessThanOrEqual(1e-12)
}

it('fits a binary response without indicators and compares unit-residual probit slopes', () => {
  const single = sem(observed.slice(300), binary)
  const multi = sem(observed, { ...binary, group: 'g' })
  expect(single.fit.df).toBe(0)
  for (const path of [single.paths[0], multi.paths[1]]) {
    precise(path.estimate, 0.5244005127080408)
    precise(path.se, 0.09366434140903827)
    precise(path.standardized, 0.3936084658453751)
    precise(path.standardizedSE, 0.059801961236843)
  }
  precise(multi.paths[0].estimate, -0.5244005127080408)
  expect(multi.likelihoodRatio.df).toBe(1)
  precise(multi.likelihoodRatio.chiSquare, 83.14443412702208)
  precise(multi.likelihoodRatio.p / 7.62718159952719e-20, 1)
  const equal = sem(observed, { ...binary, group: 'g', equalPaths: [[['x', 'y']]] })
  precise(equal.paths[0].estimate, 0)
  precise(equal.paths[1].estimate, 0)
  precise(equal.fit.chiSquare, multi.likelihoodRatio.chiSquare)
})

it('retains random predictor margins with equally or nearly equally frequent binary levels', () => {
  for (const [length, slope, se] of [
    [200, 1.3659107087306492, 0.19566661528487964],
    [201, 1.338005917026863, 0.19430065996491183],
  ]) {
    const rows = Array.from({ length }, (_, i) => ({
      x: Number(i >= 100),
      y: Number(i < 30 || (i >= 100 && i < 180)),
    }))
    const result = sem(rows, binary)
    expect(result.fit.df).toBe(0)
    precise(result.fit.srmr, 0)
    precise(result.paths[0].estimate, slope)
    precise(result.paths[0].se, se)
  }
})

it('eliminates only the zero-influence variance in each group and keeps the slope test', () => {
  const rows = observed.filter((row) => row.x !== 0)
  const multi = sem(rows, { ...binary, group: 'g' })
  expect(multi.fit.df).toBe(0)
  const path = multi.paths[1]
  precise(path.estimate, 0.5244005127080408)
  precise(path.se, 0.09389977747283083)
  precise(path.standardized, 0.4644176471641306)
  precise(path.standardizedSE, 0.06522309178256377)
  expect(multi.likelihoodRatio.df).toBe(1)
  precise(multi.likelihoodRatio.chiSquare, 102.42323722716057)
  precise(multi.likelihoodRatio.p / 4.484108124053401e-24, 1)
  const equal = sem(rows, { ...binary, group: 'g', equalPaths: [[['x', 'y']]] })
  expect(equal.fit.df).toBe(1)
  precise(equal.fit.chiSquare, multi.likelihoodRatio.chiSquare)
  const mixed = sem(
    observed.filter((r) => r.g < 0 || r.x !== 0),
    { ...binary, group: 'g' },
  )
  expect(mixed.fit.df).toBe(0)
  expect(mixed.likelihoodRatio.df).toBe(1)
  precise(mixed.paths[0].standardized, -0.3936084658453751)
  precise(mixed.paths[1].standardized, path.standardized)
})

it('shares item thresholds and loadings but allows group-specific ordered outcomes', () => {
  const result = sem(sample(), latent)
  expect(result.groups.map(({ n }) => n)).toEqual([1296, 1296])
  expect(result.fit.df).toBe(8)
  precise(result.fit.chiSquare, 0.17403148742114913)
  precise(result.paths[1].estimate, 0.6360974082969084)
  precise(result.paths[1].standardized, 0.264700538115797)
  precise(result.paths[0].se, 0.1858152258020106)
  precise(result.paths[1].se, 0.1839632859716085)
  precise(result.paths[1].standardizedSE, 0.05732580763933062)
  precise(result.differences[0].se, 0.2872018755139492)
  expect(result.likelihoodRatio.df).toBe(1)
  precise(result.likelihoodRatio.chiSquare, 44.30480584145647)
  for (const item of result.loadings) precise(item.estimate, 1)
  const continuous = sem(sample(), { ...latent, orderedOutcomes: [] })
  expect(continuous).toEqual(sem(sample(), { ...latent, orderedOutcomes: undefined }))
  expect(continuous.paths[1].estimate).not.toBeCloseTo(result.paths[1].estimate)
})

it('propagates a latent response through a mediator independently of category coding and order', () => {
  const rows = sample().filter((row) => row.g === 1)
  const options = {
    ...ordered,
    equations: { y: ['a', 'x'], a: ['x'] },
    orderedOutcomes: ['y', 'a'],
  }
  const fit = sem(
    rows.map((r) => ({ ...r, x: r.c })),
    options,
  )
  const reordered = sem(
    rows.map((r) => ({ ...r, a: 2 ** r.a, y: r.y + 3, x: r.c })),
    {
      ...options,
      orderedOutcomes: ['a', 'y'],
    },
  )
  const indirect = fit.effects[0]
  expect(indirect.nodes).toEqual(['x', 'a', 'y'])
  precise(indirect.estimate, fit.paths[2].estimate * fit.paths[0].estimate)
  precise(indirect.estimate, reordered.effects[0].estimate)
  precise(indirect.se, reordered.effects[0].se)
  precise(indirect.standardizedSE, reordered.effects[0].standardizedSE)
})

it('rejects invalid ordinal roles, missing categories and unidentified measurement scales', () => {
  const balanced = observed.filter((row) => row.x !== 0)
  expect(() => sem(balanced, { ...ordered, equations: { y: ['x'], x: ['g'] } })).toThrow(
    '有序因变量',
  )
  const invalid: Partial<SEMOptions>[] = [
    { orderedOutcomes: [] },
    { orderedOutcomes: ['x'] },
    { orderedOutcomes: ['missing'] },
    { orderedOutcomes: ['y', 'y'] },
    { estimator: 'ML' },
    { estimator: 'MLR' },
    { missing: 'fiml' },
    { bootstrap: 100 },
  ]
  for (const extra of invalid) expect(() => sem(observed, { ...binary, ...extra })).toThrow()
  const rows = sample()
  for (const name of ['F', 'a'])
    expect(() => sem(rows, { ...latent, orderedOutcomes: [name] })).toThrow()
  expect(() =>
    sem(
      rows.filter((r) => r.g === 1 || r.y !== 0),
      latent,
    ),
  ).toThrow('空类别')
  expect(() => sem(sample([-1, 1]), latent)).toThrow('识别')
  const { input } = prepareSem(observed, {
    ...ordered,
    equations: [{ outcome: 'y', predictors: ['x'] }],
    missing: 'listwise',
  })
  for (const nOrderedOutcomes of [-1, 0, 0.5, 2, 3])
    expect(() => latentModel({ ...input, nOrderedOutcomes })).toThrow()
})
