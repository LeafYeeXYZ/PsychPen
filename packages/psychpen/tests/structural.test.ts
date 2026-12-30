import { readFileSync } from 'node:fs'

import { sem, structuralModel } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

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

it('自定义有向路径逐条分解，禁止循环、复用指标或重复指定残差', () => {
  const model = structuralModel(pathModel)
  expect(model.effects[0]).toEqual({ kind: 'indirect', nodes: ['x', 'm', 'y'], products: [[1, 3]] })
  expect(model.effects.map((e) => e.kind)).toEqual(['indirect', 'indirect', 'total', 'total'])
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

it('MLR 的缩放卡方和 RMSEA 的 90% 区间与 lavaan 一致', () => {
  const observations = readFileSync(new URL('./fixtures/demo.csv', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const [m, x, y] = line.split(',').slice(1, 4).map(Number)
      return { x, m, y }
    })
  const { fit } = sem(observations, { equations: { m: ['x'], y: ['m'] }, estimator: 'MLR' })
  expect(fit.chiSquare).toBeCloseTo(1.204, 3)
  expect(fit.rmseaCI[0]).toBe(0)
  expect(fit.rmseaCI[1]).toBeCloseTo(0.148, 3)
})
