import { latentModel, prepareSem, sem, type SEMOptions } from 'psychpen/sem'
import { expect, it, vi } from 'vite-plus/test'

import * as jobs from '../src/core/parallel/jobs.ts'
import { numericRows } from './datasets'
import reference from './precision/pathContrasts.json'

const rows = Array.from({ length: 512 }, (_, i) => {
  const [x, u, w, t] = [0, 2, 4, 6].map((k) => [-2, -1, 1, 2][(i >> k) & 3])
  const m = x / 2 + u,
    z = x / 4 + w,
    g = i >= 256 ? 'B' : 'A'
  const y = m / 2 + z / 4 + (g === 'A' ? 0.125 : 0.375) * x + t
  return { g, x, m, z, y }
})
const first = ['x', 'm', 'y']
const second = ['x', 'z', 'y']
const settings: SEMOptions = {
  group: 'g',
  equations: { m: ['x'], z: ['x'], y: ['m', 'z', 'x'] },
  equalPaths: [[['x', 'y']]],
  indirectContrasts: [
    { first, second },
    { first, second: first, firstGroup: 'A', secondGroup: 'B' },
  ],
}

function check(actual: number[], expected: number[]) {
  expect(actual.length).toBe(expected.length)
  expected.forEach((v, i) => {
    expect(Math.abs(actual[i] - v) / Math.max(1, Math.abs(v)), String(i)).toBeLessThanOrEqual(1e-12)
  })
}

it.each(['ML', 'MLR'] as const)(
  '%s 的路径约束、效应之差、标准化区间和检验符合高精度参考',
  (estimator) => {
    const { fit, paths, effects, contrasts, pathTests, likelihoodRatio, differences } = sem(rows, {
      ...settings,
      estimator,
    })
    expect([fit.df, pathTests[0].df, likelihoodRatio.df]).toEqual([3, 1, 1])
    expect(paths[4].estimate).toBe(paths[9].estimate)
    expect(paths[2].estimate).not.toBe(paths[7].estimate)
    expect(pathTests[0].differences[0]).toMatchObject(differences[4])
    check([differences[4].estimate], [0.25])
    function values(
      t: (typeof contrasts)[number] | (typeof effects)[number] | (typeof paths)[number],
    ) {
      return [t.estimate, t.se, ...t.ci, t.standardized, t.standardizedSE, ...t.standardizedCI]
    }
    check(
      [
        ...values(paths[4]),
        ...values(effects[0]),
        ...values(contrasts[0]),
        ...values(effects[3]).slice(4),
        ...values(contrasts[2]),
        pathTests[0].chiSquare,
        pathTests[0].p,
        likelihoodRatio.chiSquare,
        likelihoodRatio.p,
      ],
      reference[estimator],
    )
  },
)

const observed = numericRows('HS1939', ['x1', 'x2', 'x3', 'x4', 'x5', 'x6']).map(
  ([x, m, z, y, u, w]) => ({ x, m, z, y, u, w }),
)
const zeroContrast = {
  estimate: 0,
  se: 0,
  z: NaN,
  p: NaN,
  ci: [0, 0],
  standardized: 0,
  standardizedSE: 0,
  standardizedCI: [0, 0],
}

it.each(['ML', 'MLR'] as const)('%s 逐段相等的同组间接效应之差及区间精确为零', (estimator) => {
  const fit = sem(observed, {
    estimator,
    equations: { m: ['x'], z: ['x'], y: ['x', 'm', 'z'] },
    equalPaths: [
      [
        ['x', 'm'],
        ['x', 'z'],
      ],
      [
        ['m', 'y'],
        ['z', 'y'],
      ],
    ],
    indirectContrasts: [{ first, second }],
  })
  expect(fit.contrasts[0]).toMatchObject(zeroContrast)
  const [a, b] = fit.effects.filter((t) => t.kind === 'indirect')
  expect(a.standardized).toBe(b.standardized)
})

it('相同系数按不同次序相乘，原样本与重抽样均保持零差值', () => {
  const fit = sem(observed, {
    estimator: 'ML',
    equations: { m: ['x'], z: ['x'], u: ['m'], w: ['z'], y: ['u', 'w', 'x'] },
    equalPaths: [
      [
        ['x', 'm'],
        ['w', 'y'],
      ],
      [
        ['m', 'u'],
        ['x', 'z'],
      ],
      [
        ['u', 'y'],
        ['z', 'w'],
      ],
    ],
    indirectContrasts: [{ first: ['x', 'm', 'u', 'y'], second: ['x', 'z', 'w', 'y'] }],
    bootstrap: 100,
  })
  expect(fit.contrasts[0]).toMatchObject(zeroContrast)
  expect(fit.bootstrap?.contrasts[0]).toMatchObject({ se: 0, ci: [0, 0] })
})

it('跨组相等的原始路径仍按各组标准差分别标准化', () => {
  const fit = sem(rows, {
    ...settings,
    estimator: 'ML',
    equalPaths: [[['x', 'm']], [['m', 'y']]],
    indirectContrasts: [{ first, second: first, firstGroup: 'A', secondGroup: 'B' }],
  })
  const [diff] = fit.contrasts
  expect(diff.estimate).toBe(0)
  expect(diff.se).toBe(0)
  const [a, b] = [0.125, 0.375].map(
    (direct) => 0.25 / Math.sqrt(1 + 0.5 ** 2 + 0.25 ** 2 + (direct + 0.25 + 0.0625) ** 2),
  )
  check([diff.standardized], [a - b])
  expect(diff.standardizedSE).toBeGreaterThan(0)
})

it('部分路径相等时保留微小的真实效应差及其不确定性', () => {
  const delta = 2 ** -40
  const sample = rows.slice(0, 256).map(({ x, m, z, y }) => {
    const w = z + x / 4
    const residual = y - m / 2 - z / 4 - x / 8
    return { x, m, z: w, y: m / 2 + (0.5 - delta) * w + x / 8 + residual }
  })
  const [diff] = sem(sample, {
    equations: settings.equations,
    estimator: 'ML',
    equalPaths: [
      [
        ['x', 'm'],
        ['x', 'z'],
      ],
    ],
    indirectContrasts: [{ first, second }],
  }).contrasts
  expect(Math.abs(diff.estimate - delta / 2)).toBeLessThan(1e-15)
  expect(diff.standardized).toBeGreaterThan(0)
  expect(diff.standardizedSE).toBeGreaterThan(0)
})

it('不同量纲的路径按原始系数施加相等约束，Wald 检验使用同一回归内的协方差', () => {
  const sample = rows.slice(0, 256).map(({ x, m, y }) => ({ x, m: m * 4, y }))
  const model = sem(sample, {
    equations: { y: ['x', 'm'] },
    estimator: 'ML',
    equalPaths: [
      [
        ['x', 'y'],
        ['m', 'y'],
      ],
    ],
  })
  const [a, b] = model.paths
  expect(a.estimate).toBe(b.estimate)
  expect(a.standardized).not.toBe(b.standardized)
  // Regress y on x + 4m. In the free fit Var(x)=2.5, Var(4m)=50, Cov(x,4m)=5.
  const slope = (0.4375 * 3 + 0.5 * 4) / 25
  const se = Math.sqrt(((1 + 1 / 16) * (1 + 9 / 16)) / 256)
  check([a.estimate, model.pathTests[0].differences[0].se], [slope, se])
})

it('三个组中只约束两组，并检验三系数联合相等', () => {
  const extra = rows.slice(0, 256).map((row) => ({ ...row, g: 'C', y: row.y + row.x }))
  const sample = [...rows, ...extra]
  const constrained = sem(sample, {
    ...settings,
    estimator: 'ML',
    equalPaths: [
      [
        ['x', 'y', 'A'],
        ['x', 'y', 'B'],
      ],
      [['x', 'm']],
    ],
  })
  expect(constrained.pathTests.map((t) => t.df)).toEqual([1, 2])
  expect(constrained.likelihoodRatio.df).toBe(3)
  check(
    [constrained.paths[4].estimate, constrained.paths[9].estimate, constrained.paths[14].estimate],
    [0.25, 0.25, 1.125],
  )
})

it('组内重抽样保留约束，按相同抽样次序计算间接效应差并兼容单线程回退', () => {
  const options: SEMOptions = { ...settings, estimator: 'ML', bootstrap: 101, seed: 1024 }
  const threads = vi.spyOn(jobs, 'threads').mockReturnValue(1)
  try {
    const single = sem(rows, options).bootstrap
    expect(single?.used).toBe(101)
    expect(single?.contrasts).toHaveLength(3)
    expect(single?.effects[4].ci).toEqual(single?.effects[13].ci)
    threads.mockReturnValue(3)
    expect(sem(rows, options).bootstrap).toEqual(single)
    const swapped = sem(rows, {
      ...options,
      indirectContrasts: [{ first: second, second: first }],
    }).bootstrap
    const [low, high] = swapped?.contrasts[0].ci ?? []
    check([-(low ?? NaN), -(high ?? NaN)], single?.contrasts[0].ci.toReversed() ?? [])
  } finally {
    threads.mockRestore()
  }
})

it('拒绝重复、未知、单项路径约束及不匹配的间接效应对比', () => {
  const invalid: Partial<SEMOptions>[] = [
    {
      equalPaths: [
        [
          ['x', 'y'],
          ['x', 'y', 'A'],
        ],
      ],
    },
    { equalPaths: [[['x', 'y', 'A']]] },
    {
      equalPaths: [
        [
          ['x', 'y', 'A'],
          ['x', 'y', 'C'],
        ],
      ],
    },
    { equalPaths: [[['y', 'm']]] },
    { indirectContrasts: [{ first, second: first }] },
    { indirectContrasts: [{ first, second, firstGroup: 'A' }] },
    { indirectContrasts: [{ first, second: ['x', 'y'] }] },
    {
      indirectContrasts: [
        { first, second },
        { first, second },
      ],
    },
  ]
  for (const options of invalid)
    expect(() => sem(rows, { ...settings, ...options })).toThrow(RangeError)
  expect(sem(rows, { ...settings, equalPaths: [], indirectContrasts: [] })).toEqual(
    sem(rows, { group: settings.group, equations: settings.equations }),
  )
})

it('底层输入拒绝不存在的组别、路径、效应和总效应对比', () => {
  const { input } = prepareSem(rows, {
    group: 'g',
    estimator: 'ML',
    missing: 'listwise',
    equations: Object.entries(settings.equations).map(([outcome, predictors]) => ({
      outcome,
      predictors: [...predictors],
    })),
  })
  expect(() =>
    latentModel({
      ...input,
      equalPaths: [
        [
          [0, 1],
          [0, 1],
        ],
      ],
    }),
  ).toThrow(RangeError)
  expect(() =>
    latentModel({
      ...input,
      equalPaths: [
        [
          [0, 1],
          [2, 1],
        ],
      ],
    }),
  ).toThrow(RangeError)
  expect(() =>
    latentModel({
      ...input,
      equalPaths: [
        [
          [0, 1],
          [0, 999],
        ],
      ],
    }),
  ).toThrow(RangeError)
  expect(() =>
    latentModel({
      ...input,
      indirectContrasts: [
        [
          [0, 1],
          [0, 3],
        ],
      ],
    }),
  ).toThrow(RangeError)
  expect(() =>
    latentModel({
      ...input,
      indirectContrasts: [
        [
          [0, 1],
          [0, 999],
        ],
      ],
    }),
  ).toThrow(RangeError)
})
