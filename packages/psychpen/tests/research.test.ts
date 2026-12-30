import { adjustPValues } from 'psychpen/distributions'
import { LinearRegressionStandard } from 'psychpen/regression'
import { expect, it } from 'vite-plus/test'

it('HC3、Cook 距离与本机 R 矩阵公式一致', () => {
  const data = Array.from({ length: 60 }, (_, i) => {
    const g = i % 3,
      x = Math.sin(i * 0.31) + i / 30
    return {
      x,
      y: 0.4 * x + Math.cos(i * 0.71) + (g + 1) * 0.23,
      z: Math.sin(i * 1.2) + x / 8,
    }
  })
  const fit = new LinearRegressionStandard(
    data.map(({ x, z }) => [x, z]),
    data.map(({ y }) => y),
  )
  const d = fit.diagnostics()
  ;[0.16104759327, 0.128672756153, 0.139576585147].forEach((v, i) =>
    expect(d?.errors[i]).toBeCloseTo(v, 10),
  )
  expect(d?.observations[44].cook).toBeCloseTo(0.0845603488615, 10)
})

it('控制相关矩阵的多重比较族', () => {
  const ps = [0.04, 0.01, 0.6, 0.04]
  expect(adjustPValues(ps, 'holm')).toEqual([0.12, 0.04, 0.6, 0.12])
  expect(adjustPValues(ps, 'BH')[0]).toBeCloseTo(0.053333333)
  expect(adjustPValues(ps, 'bonferroni')).toEqual([0.16, 0.04, 1, 0.16])
})
