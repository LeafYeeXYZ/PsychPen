import { fitMimic, type MimicFit, type MimicOptions } from 'psychpen/sem'
import { expect, it, vi } from 'vite-plus/test'

import { numericRows } from './datasets'
import reference from './precision/mimic.json'

const names = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8']
const rows = numericRows('HS1939', names).map((row) =>
  Object.fromEntries(names.map((name, i) => [name, row[i]])),
)
const options: MimicOptions = {
  factors: { F: ['x4', 'x5', 'x6'] },
  causes: ['x1'],
  dif: [{ item: 'x5', cause: 'x1' }],
}

function check(actual: (number | undefined)[], expected: number[]) {
  expect(actual).toHaveLength(expected.length)
  for (const [i, r] of expected.entries()) {
    const delta = Math.abs(Number(actual[i]) - r)
    expect(delta / Math.max(1, Math.abs(r)), String(actual[i]) + ' vs ' + r).toBeLessThanOrEqual(
      1e-12,
    )
    if (r > 0 && r < 1e-8) expect(delta / r).toBeLessThanOrEqual(1e-12)
  }
}

function compare(result: MimicFit) {
  const target = reference[result.estimator]
  const { fit, difference, effects, dif } = result
  expect(fit.df).toBe(1)
  expect(difference?.df).toBe(1)
  check([fit.chi, fit.p], target.fit)
  check([difference?.chi, difference?.p], target.difference)
  for (const [path, expected] of [
    [effects[0], target.effect],
    [dif[0], target.dif],
  ] as const) {
    const { estimate, se, z, p, lower, upper, standardized } = path
    check(
      [estimate, se, z, p, lower, upper, standardized, path.standardizedSE, ...path.standardizedCI],
      expected,
    )
  }
  expect(dif[0].holm).toBe(dif[0].p)
}

for (const estimator of ['ML', 'MLR'] as const) {
  it(estimator + ' 的 MIMIC 路径、DIF 和差异检验与反向回归的独立参考一致', () => {
    const result = fitMimic([...rows, { x1: null, x4: 1, x5: 1, x6: 1 }], { ...options, estimator })
    expect(result.n).toBe(301)
    expect(result.anchors).toEqual([{ factor: 'F', cause: 'x1', items: ['x4', 'x6'] }])
    compare(result)
  })
}

function binaryData(levels: number[]) {
  const data: Record<string, number>[] = []
  for (const x of levels)
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        for (const c of [-1, 1]) {
          const count = 24 + 5 * a * c + 4 * b * (a + c) + x * (4 * (a + c) + b)
          for (let i = 0; i < count; i++) data.push({ x1: x, x4: a, x5: b, x6: c })
        }
  return data
}

it('二分类题的 Delta 反应尺度与精确频数参考一致，单自由度精确拟合的 p 值有效', () => {
  const data = binaryData([-1, 0, 1])
  const run = () => fitMimic(data, { ...options, estimator: 'WLSMV' })
  const result = run()
  expect(result.n).toBe(576)
  compare(result)
  try {
    vi.stubGlobal('WebAssembly', undefined)
    expect(run()).toEqual(result)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('等频二分类原因变量重编码后保留标准化路径和 DIF 差异检验', () => {
  const data = binaryData([-1, 1])
  const settings = { ...options, estimator: 'WLSMV' } as const
  const a = fitMimic(data, settings)
  const b = fitMimic(
    data.map((r) => ({ ...r, x1: (r.x1 + 1) / 2 })),
    settings,
  )
  for (const result of [a, b]) {
    expect(result.fit.df).toBe(1)
    expect(result.difference?.df).toBe(1)
  }
  expect(b.difference).toEqual(a.difference)
  for (const [x, y] of [
    [a.effects[0], b.effects[0]],
    [a.dif[0], b.dif[0]],
  ]) {
    check(
      [y.estimate, y.se, y.standardized, y.standardizedSE],
      [2 * x.estimate, 2 * x.se, x.standardized, x.standardizedSE],
    )
  }
})

it('二分类和多分类有序题可同时拟合，重新编码类别不改变结果', () => {
  const data = rows.map(({ x1, x4, x5, x6 }) => ({
    x1,
    x4: Number(x4 > 3),
    x5: Math.min(5, Math.floor(x5)),
    x6: Math.min(5, Math.floor(x6)),
  }))
  const settings = { ...options, estimator: 'WLSMV' } as const
  const result = fitMimic(data, settings)
  expect(result.difference?.df).toBe(1)
  expect(result.dif[0].p).toBeGreaterThan(0)
  expect(
    fitMimic(
      data.map((r) => ({ ...r, x4: r.x4 * 5 + 3, x5: r.x5 ** 3 })),
      settings,
    ),
  ).toEqual(result)
})

it('按原因与因子确定锚题，联合检验与 Holm 校正包含全部直接效应', () => {
  const { dif, effects, difference, anchors, estimator } = fitMimic(rows, {
    factors: { F: ['x4', 'x5', 'x6'], G: ['x1', 'x2', 'x3'] },
    causes: ['x7', 'x8'],
    dif: [
      { item: 'x5', cause: 'x7' },
      { item: 'x2', cause: 'x8' },
    ],
  })
  expect(estimator).toBe('MLR')
  expect(effects).toHaveLength(4)
  expect(anchors.map((a) => a.items)).toEqual([
    ['x4', 'x6'],
    ['x4', 'x5', 'x6'],
    ['x1', 'x2', 'x3'],
    ['x1', 'x3'],
  ])
  expect(difference?.df).toBe(2)
  expect(dif[0].holm).toBe(2 * dif[0].p)
  expect(dif[1].holm).toBe(Math.max(dif[0].holm, dif[1].p))
  const baseline = fitMimic(rows, { ...options, dif: [] })
  expect(baseline.dif).toEqual([])
  expect(baseline.difference).toBeUndefined()
})

it('拒绝未知字段、重复路径、无锚题或无效数据', () => {
  const direct = { item: 'x5', cause: 'x1' }
  for (const bad of [
    { factors: { F: ['x1', 'x4', 'x5'] } },
    { factors: { F: ['x4', 'x5'] } },
    { causes: [] },
    { dif: ['x4', 'x5', 'x6'].map((item) => ({ item, cause: 'x1' })) },
    { dif: [direct, direct] },
    { dif: [{ ...direct, item: 'x8' }] },
    { dif: [{ ...direct, cause: 'x8' }] },
    { dif: [{ ...direct, typo: 1 }] },
    { missing: 'fiml' },
  ])
    expect(() => fitMimic(rows, { ...options, ...bad })).toThrow()
  // @ts-expect-error Invalid estimator from external JSON.
  expect(() => fitMimic(rows, { ...options, estimator: 'DWLS' })).toThrow()
  expect(() => fitMimic(rows, { ...options, estimator: 'WLSMV' })).toThrow()
  expect(() =>
    fitMimic(
      rows.map((r) => ({ ...r, x1: 1 })),
      options,
    ),
  ).toThrow()
})
