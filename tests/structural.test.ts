import { readFileSync } from 'node:fs'

import { afterAll, describe, expect, it, vi } from 'vite-plus/test'

import { conditionalAnalysis } from '../src/lib/calculates/conditional'
import { closeIdleR } from '../src/lib/calculates/r/runtime'
import { moderation } from '../src/lib/calculates/regressionReports'
import { structuralReport } from '../src/lib/calculates/structural'
import { structuralModel } from '../src/lib/calculates/structuralModel'
vi.mock(import('../src/lib/calculates/runBootstrap'), () => import('./fixtures/bootstrap'))
vi.mock('../src/hooks/useStates', () => ({ useStates: { getState: () => ({ disabled: false }) } }))
vi.mock('webr', async (original) => {
  const w = await original<typeof import('webr')>()
  return {
    ...w,
    WebR: class extends w.WebR {
      constructor(opts: ConstructorParameters<typeof w.WebR>[0]) {
        super({ ...opts, channelType: w.ChannelType.PostMessage })
      }
    },
  }
})
const signal = new AbortController().signal
afterAll(closeIdleR)

const data = Array.from({ length: 160 }, (_, i) => {
  const x = Math.sin(0.21 * i) + Math.cos(0.78 * i),
    w = 4 + Math.sin(0.47 * i) + Math.cos(0.13 * i),
    z = Math.sin(0.36 * i)
  const m = 0.45 * x + 0.7 * x * (w - 4) + 0.3 * z + Math.cos(0.9 * i)
  const y = 0.25 * x + 0.6 * m - 0.5 * m * (w - 4) + 0.25 * z + Math.sin(0.95 * i)
  return { x, w, m, y, z, g: i % 2 ? 'A' : 'B' }
})
const index = (r: string) =>
  Number(
    r
      .split('| 调节中介指数 | ')[1]
      .split(' |')[0]
      .replace(/<[^>]+>/g, ''),
  )
const base = { x: 'x', w: 'w', controls: ['z'], kind: 'continuous' as const, points: '3， 4, 9' }
const opts = { ...base, m: 'm', y: 'y', stage: 'first' as const, B: 200, seed: 17 }
describe('有调节的中介与显著区间', () => {
  it('按原始量尺探查，临界点与 R lm、vcov 和 polyroot 一致', () => {
    const model = moderation(data, { ...base, y: 'm' })
    expect(model.slopes[0].b).toBeCloseTo(-0.41226, 5)
    expect(model.slopes[2].name).toContain('外推')
    expect(model.region?.borders[0]).toBeCloseTo(3.3257800727805, 7)
    expect(model.region?.borders[1]).toBeCloseTo(3.6168932571623, 7)
    expect(model.region?.sections.map((s) => s.significant)).toEqual([true, false, true])
    expect(moderation(data, { ...base, kind: 'categorical', w: 'g', y: 'm' }).report).not.toContain(
      'Johnson',
    )
    expect(() => moderation(data, { ...base, y: 'm', points: '1,e' })).toThrow('W 取值')
  })
  it('两阶段指数与独立 R 回归乘积一致，固定种子完整复现', async () => {
    const a = (await conditionalAnalysis(data, opts, signal)).report
    expect(a).toContain('.419')
    expect(a).toContain('-.201')
    expect(a).toContain('200 / 200')
    expect((await conditionalAnalysis(data, opts, signal)).report).toBe(a)
    const b = (await conditionalAnalysis(data, { ...opts, stage: 'second', points: '4' }, signal))
      .report
    expect(b).toContain('-.243')
    expect(b).not.toMatch(/NaN|undefined/)
  }, 30000)
  it('二分类参照顺序决定指数方向，拒绝共线和重复列', async () => {
    const c = { ...opts, kind: 'categorical' as const, w: 'g', controls: [] }
    const first = (await conditionalAnalysis(data, c, signal)).report,
      other = (await conditionalAnalysis(data, { ...c, reference: 'B' }, signal)).report

    expect(index(first)).toBeCloseTo(-index(other), 6)
    expect(other).toContain('0 = B')
    await expect(conditionalAnalysis(data, { ...opts, w: 'x' }, signal)).rejects.toThrow('重复')
    await expect(
      conditionalAnalysis(
        data.map((d) => ({ ...d, w: d.x })),
        opts,
        signal,
      ),
    ).rejects.toThrow('共线性')
  }, 30000)
})

const pathModel = {
  equations: [
    { outcome: 'm', predictors: ['x', 'z'] },
    { outcome: 'y', predictors: ['m', 'x', 'z'] },
  ],
  estimator: 'ML' as const,
  missing: 'listwise' as const,
  B: 0,
  seed: 2026,
}
const factors = [
  { name: '动机', items: ['a1', 'a2', 'a3'] },
  { name: '习惯', items: ['b1', 'b2', 'b3'] },
  { name: '投入', items: ['c1', 'c2', 'c3'] },
]
const latentModel = {
  ...pathModel,
  factors,
  equations: [
    { outcome: '习惯', predictors: ['动机'] },
    { outcome: '投入', predictors: ['习惯', '动机'] },
  ],
}
const survey = Array.from({ length: 480 }, (_, i) => {
  const g = i % 2,
    s = (k: number) => Math.sin((i + 2) * 0.0743 * k)
  const a = s(2),
    b = (g ? 0.65 : 0.25) * a + s(4),
    c = 0.4 * b + 0.25 * a + s(6)
  return {
    g,
    a1: a + s(9) * 0.6,
    a2: 0.85 * a + s(11) * 0.5,
    a3: 0.9 * a + s(13) * 0.75,
    b1: b + s(15) * 0.51,
    b2: 0.9 * b + s(17) * 0.6,
    b3: b + s(19) * 0.7,
    c1: c + s(21) * 0.6,
    c2: c + s(23) * 0.6,
    c3: 0.95 * c + s(25) * 0.6,
  }
})
it('自定义有向路径逐条分解，禁止循环、复用指标或重复指定残差', () => {
  const model = structuralModel(pathModel)
  expect(model.effects[0]).toEqual({ kind: '特定间接', nodes: ['x', 'm', 'y'], products: [[1, 3]] })
  expect(model.effects.map((e) => e.kind)).toEqual(['特定间接', '特定间接', '总效应', '总效应'])
  expect(() =>
    structuralModel({
      ...pathModel,
      equations: [...pathModel.equations, { outcome: 'x', predictors: ['y'] }],
    }),
  ).toThrow('循环')
  expect(() =>
    structuralModel({
      ...latentModel,
      equations: [...latentModel.equations, { outcome: 'a1', predictors: ['习惯'] }],
    }),
  ).toThrow('测量指标')
  expect(() =>
    structuralModel({
      ...latentModel,
      covariances: [
        ['a1', 'a2'],
        ['a2', 'a1'],
      ],
    }),
  ).toThrow('重复')
  const malicious = 'x ~ __ + stop(1)'
  expect(
    JSON.stringify(
      structuralModel({ equations: [{ outcome: malicious, predictors: ['y'] }] }).params,
    ),
  ).not.toContain('stop')
})
describe.runIf(process.env.TEST_WEBR_PACKAGES === '1')('webR 结构方程', () => {
  it('内置样例 MLR 的 90% RMSEA 区间以独立 R 反演结果为准', async () => {
    const demo = readFileSync(new URL('../public/demo.csv', import.meta.url), 'utf8')
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((line) => {
        const [m, x, y] = line.split(',').slice(1, 4).map(Number)
        return { x, m, y }
      })
    const report = await structuralReport(
      demo,
      {
        ...pathModel,
        equations: [
          { outcome: 'm', predictors: ['x'] },
          { outcome: 'y', predictors: ['m'] },
        ],
        estimator: 'MLR',
      },
      signal,
    )
    // R: sqrt(uniroot(function(z) pchisq(3.0410259,1,ncp=z)-.05,c(0,50))$root/85)
    expect(report.replaceAll(/<\/?i>/g, '')).toContain('[.000, .368]')
    expect(report).toContain('3.041')
  }, 160000)
  it('观测变量中介效应、总效应与独立 R lm 一致', async () => {
    const report = await structuralReport(data, pathModel, signal)
    expect(report).toContain('恰好识别')
    expect(report).toContain('.466')
    expect(report).toMatch(/特定间接 · x → m → y [^\n]+?\.227/)
    expect(report).toMatch(/总效应 · x → y [^\n]+?\.076/)
    expect(report).not.toMatch(/NaN|undefined/)
    const single = await structuralReport(
      data,
      { ...pathModel, equations: [{ predictors: ['x'], outcome: 'y' }] },
      signal,
    )
    expect(single).not.toContain('间接效应和总效应')
  }, 160000)
  it('潜变量模型、组序、载荷相等时路径差异与 FIML', async () => {
    const report = await structuralReport(
      survey.slice(1),
      { ...latentModel, estimator: 'MLR', group: 'g' },
      signal,
    )
    expect(report).toContain('0 n = 239，1 n = 240')
    expect(report).toContain('动机 → 习惯 → 投入')
    expect(report).toContain('差异 χ²(3)')
    expect(report).toContain('测量模型载荷')
    expect(report).not.toMatch(/NaN|undefined/)
    const missing = survey.map((r, i) => (i % 10 === 0 ? { ...r, a1: undefined } : r))
    expect(
      await structuralReport(
        missing,
        { ...latentModel, missing: 'fiml', covariances: [['a2', 'a3']] },
        signal,
      ),
    ).toContain('纳入 480 条')
  }, 160000)
  it('有序潜变量单组 WLSMV 和无序变量的限制', async () => {
    const ordered = survey.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [
          k,
          Number(v > -0.25) + Number(v > 0.5) + Number(v > 0),
        ]),
      ),
    )
    const report = await structuralReport(ordered, { ...latentModel, estimator: 'WLSMV' }, signal)
    expect(report).toContain('校正 χ²')
    await expect(
      structuralReport(ordered, { ...latentModel, estimator: 'WLSMV', missing: 'fiml' }, signal),
    ).rejects.toThrow('整行删除')
  }, 160000)
  it('ML 模型按边号分解重抽样样本', async () => {
    const report = await structuralReport(data, { ...pathModel, B: 100 }, signal)
    expect(report).toContain('有效 100 / 100 次')
    expect(report).toContain('Boot SE')
  }, 200000)
})
