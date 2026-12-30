import { latentColumns, prepareCfa, sem } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

import { latentModel, type CfaInput } from '../src/core/latent'
import { admissible, design, implied } from '../src/core/latent/model'
import { ordinalSample } from '../src/core/latent/ordinalSample'
import { normalSample } from '../src/core/latent/patterns'
import { practiceCsv } from './fixtures/practice'

// Fixed outputs from tests/latentReference.R keep CI independent of R.
const rows = practiceCsv()
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(','))
const items = Array.from({ length: 8 }, (_, i) => 16 + i)
const columns = (indices = items) =>
  indices.map((j) => Float64Array.from(rows, (row) => Number(row[j])))
const cfa = (overrides: Partial<CfaInput> = {}) => {
  const result = latentModel({
    kind: 'cfa',
    groups: [columns()],
    sizes: [4, 4],
    estimator: 'MLR',
    fiml: false,
    compare: false,
    steps: [],
    ...overrides,
  })
  if (!('steps' in result)) throw new Error('CFA')
  return result
}
function close(actual: number[], expected: number[], digits = 5) {
  expect(actual.length).toBeGreaterThanOrEqual(expected.length)
  expected.forEach((v, i) => expect(actual[i]).toBeCloseTo(v, digits))
}
function split(cols: Float64Array[], start = 0) {
  return ['对照组', '训练组'].map((label) =>
    cols.map((col) => col.filter((_, i) => i >= start && rows[i][2] === label)),
  )
}
it('串联中介的 ML 路径、标准误和效应符合独立参考值', () => {
  // Serial model in benchmarks/precision/structural.py, checked at 100 and 150 digits.
  const records = rows.map((row) => ({ a: +row[16], b: +row[17], c: +row[18], d: +row[19] }))
  const { fit, paths, effects } = sem(records, {
    estimator: 'ML',
    equations: { b: ['a'], c: ['b'], d: ['c', 'a'] },
  })
  expect(fit.df).toBe(2)
  const via = effects.find((e) => e.nodes.join('') === 'abcd')
  const total = effects.find((e) => e.kind === 'total')
  for (const [actual, ref] of [
    [fit.chiSquare, 69.94511312895118],
    [paths.find((p) => p.from === 'c')?.estimate, 0.37285856744740964],
    [paths.find((p) => p.from === 'a' && p.to === 'd')?.se, 0.05391980856581268],
    [via?.estimate, 0.08599709376563151],
    [via?.se, 0.019075837058596046],
    [total?.standardized, 0.3972199398173358],
  ] as const) {
    expect(Math.abs(Number(actual) - ref) / Math.max(1, Math.abs(ref))).toBeLessThanOrEqual(1e-12)
  }
})

it('CFA 区分估计方法和缺失模式，拒绝未识别的单因子模型', () => {
  const sample = Array.from({ length: 12 }, (_, i) => ({ a: i % 6, b: i % 3 }))
  const options = {
    factors: [{ name: 'a', items: ['a', 'b'] }],
    estimator: 'WLSMV' as const,
    missing: 'listwise' as const,
  }
  expect(() => prepareCfa(sample, { ...options, missing: 'fiml' })).toThrow('整行删除')
  expect(() => prepareCfa(sample, options)).toThrow('3 道题')
})

it('单组有序 CFA 用 Delta 定标，复核 WLSMV 的缩放统计量、RMSEA、区间、载荷与标准误', () => {
  const result = cfa({ estimator: 'WLSMV' })
  close(
    result.fit,
    [2, 24.81284506, 19, 0.16679533, 0.99386145, 0.99095372, 0.03577821, 0, 0.07095582, 0.04210279],
  )
  close(result.loadings[1], [1, 1, 2, 1.06118216, 0.08837736, 12.00739791], 4)
  for (const row of result.loadings) {
    const marker = result.loadings[row[1] === 1 ? 0 : 4]
    expect(row[3]).toBeCloseTo(row[7] / marker[7], 12)
  }
  close(result.quality[0], [1, 1, 0.83548369, 0.55953752, 0])
  expect(result.fit.slice(-2).every(Number.isNaN)).toBe(true)
})

it('有序 CFA 两组不等样本量，检验严格等价和潜均值', () => {
  const result = cfa({ estimator: 'WLSMV', groups: split(columns(), 1), steps: [1, 2, 3, 4] })
  expect(result.n).toEqual([119, 120])
  close(
    result.steps[3].fit,
    [2, 86.30758821, 74, 0.15515138, 0.98742069, 0.99048052, 0.03746377, 0, 0.06719934, 0.05771246],
    4,
  )
  close(result.steps[3].diff, [14.54391651, 8, 0.06864445], 4)
  close(result.means[0], [2, 1, -0.33862365, 0.17358044, -1.95081687, 0.05107883], 4)
})

it('多缺失模式下保留部分观测，复核 MLR、FIML、组间约束及潜均值', () => {
  const cols = columns()
  for (let i = 0; i < rows.length; i++) {
    if (i % 11 === 0) cols[3][i] = NaN
    if (i % 7 === 1) cols[5][i] = NaN
  }
  const one = cfa({ groups: [cols], fiml: true })
  expect(one.n).toEqual([240])
  const shifted = cols.map((col) => col.map((v) => v + 1000))
  const translated = cfa({ groups: [shifted], fiml: true })
  expect(translated.fit[9]).toBeCloseTo(one.fit[9], 11)
  for (const exponent of [-700, 700]) {
    const scaled = cols.map((col) => col.map((v) => v * 2 ** exponent))
    const model = cfa({ groups: [scaled], fiml: true })
    // Fit indices and standardized loadings are scale invariant. AIC and BIC depend on units.
    close(model.fit, one.fit.slice(0, 10), 9)
    for (const [i, row] of model.loadings.entries()) {
      expect(row[7]).toBeCloseTo(one.loadings[i][7], 10)
    }
  }
  close(
    one.fit,
    [
      2, 23.54750184, 19, 0.21408583, 0.99183475, 0.98796699, 0.03157941, 0, 0.0682781, 0.04226865,
      5001.62097643, 5088.63694951,
    ],
    4,
  )
  const two = cfa({ groups: split(cols), fiml: true, steps: [1, 2, 3] })
  close(two.steps[1].fit, [2, 51.18253344, 50, 0.4270328], 4)
  close(two.steps[1].diff, [9.60625303, 6, 0.14224307], 4)
  close(two.means[0], [2, 1, -0.22473572, 0.10858449, -2.06968533, 0.03848182], 4)
})

it('混合连续协变量、连续结局与有序测量指标，复核路径和链式间接效应', () => {
  const fit = latentModel({
    kind: 'sem',
    groups: [columns([...items, 9, 6])],
    sizes: [4, 4],
    paths: [
      [10, 9],
      [11, 10],
      [8, 11],
      [8, 9],
    ],
    covariances: [],
    effects: [[[0, 1, 2]], [[0, 1, 2], [3]]],
    estimator: 'WLSMV',
    fiml: false,
    B: 0,
    seed: 2026,
  })
  if (!('paths' in fit)) throw new Error('SEM')
  close(
    fit.fit,
    [
      57.40169919, 33, 0.0053137, 0.97714078, 0.96882833, 0.05562296, 0.03018947, 0.0791963,
      0.05320937,
    ],
    4,
  )
  close(fit.paths[0], [1, 1, 0.04734164, 0.00555175, 8.5273366], 4)
  close(fit.effects[0], [1, 1, 0.09279475, 0.02341849, 3.96245667], 4)
  close(fit.effects[1], [1, 2, 0.64180745, 0.08792974, 7.29909432], 4)
})

it('换量纲、平移和反向计分后，载荷恢复原单位，拟合和标准化绝对值不变', () => {
  const original = cfa()
  const cols = columns()
  cols[1] = cols[1].map((x) => 1e5 - x * 25)
  const reversed = cfa({ groups: [cols] })
  close(reversed.fit, original.fit.slice(0, 10))
  expect(reversed.loadings[1][3]).toBeCloseTo(-25 * original.loadings[1][3], 5)
  expect(reversed.loadings[1][7]).toBeCloseTo(-original.loadings[1][7], 6)
  expect(reversed.quality[0][4]).toBe(1)
})

it('大幅平移完整题目后保留小数部分，不改变原始列', () => {
  const source = columns()
  const shifted = source.map((v) => v.map((x) => x + 2 ** 50))
  const before = shifted.map((v) => v.slice())
  const a = cfa({ groups: [source], estimator: 'ML' })
  const b = cfa({ groups: [shifted], estimator: 'ML' })
  expect(shifted).toEqual(before)
  expect(b.fit[1]).toBeCloseTo(a.fit[1], 9)
  for (const [i, row] of b.loadings.entries()) {
    expect(row[3]).toBeCloseTo(a.loadings[i][3], 10)
    expect(row[4]).toBeCloseTo(a.loadings[i][4], 10)
  }
})

it('二分类题的空格校正、独立性与近完全相关符合 lavaan', () => {
  // lavaan 0.7-4, lavCor(x, ordered = names(x), output = "cor").
  for (const [counts, expected] of [
    [[44, 0, 11, 50], 0.97627400250015],
    [[8, 8, 8, 8], 0],
    [[120, 1, 3, 159], 0.999],
  ] as const) {
    const cells = counts.flatMap((n, i) => Array<number>(n).fill(i))
    const x = Float64Array.from(cells, (v) => v >> 1)
    const y = Float64Array.from(cells, (v) => v % 2)
    const xy = ordinalSample([x, y], 2, 1)
    const flipped = ordinalSample([x, y.map((v) => 1 - v)], 2, 1)
    expect(xy.cov[0][1]).toBeCloseTo(expected, 9)
    expect(flipped.cov[0][1]).toBeCloseTo(-expected, 9)
    expect(flipped.gamma[2][2]).toBeCloseTo(xy.gamma[2][2], 9)
  }
})

it('拒绝重复题、空类别和没有共同观测的 FIML 变量', () => {
  const cols = columns()
  cols[1] = cols[0].slice()
  expect(() => cfa({ groups: [cols] })).toThrow('正定')
  const sample = rows.map((r) => ({
    g: r[2],
    x: r[2] === '训练组' ? Math.min(Number(r[16]), 4) : Number(r[16]),
  }))
  expect(() => latentColumns(sample, ['x'], 'g', false, 1, true)).toThrow('空类别')
  const sparse = columns()
  for (let i = 0; i < rows.length; i++) sparse[i % 2][i] = NaN
  expect(() => cfa({ groups: [sparse], fiml: true })).toThrow('没有共同观测')
})

it('检查完整扰动矩阵，拒绝跨测量指标与潜变量的不可能残差相关', () => {
  const cols = columns()
  const model = design(
    {
      kind: 'sem',
      sizes: [4, 4],
      groups: [cols],
      paths: [[9, 8]],
      covariances: [[0, 9]],
      effects: [],
      estimator: 'ML',
      fiml: false,
      B: 0,
      seed: 2026,
    },
    [normalSample(cols)],
    0,
  )
  const group = model.groups[0]
  expect(admissible(group, implied(group, model.initial))).toBe(true)
  const x = model.initial.slice()
  x[group.covariances[0].id] = 10
  expect(admissible(group, implied(group, x))).toBe(false)
})

it('在分配大矩阵前拦截超限输入', () => {
  const wide = Array<Float64Array>(800).fill(columns()[0])
  expect(() => cfa({ groups: [wide], sizes: [800] })).toThrow('待估参数过多')
  const missing = Array.from({ length: 60 }, () => columns()[0])
  missing[0][0] = NaN
  expect(() => cfa({ groups: [missing], sizes: [60], fiml: true })).toThrow('饱和模型过大')
  expect(() =>
    cfa({ groups: [Array<Float64Array>(90).fill(missing[1])], sizes: [90], estimator: 'WLSMV' }),
  ).toThrow('权重矩阵过大')
})
