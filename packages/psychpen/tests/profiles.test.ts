import { estimateProfiles } from 'psychpen/profiles'
import { describe, expect, it } from 'vite-plus/test'

const rows = Array.from({ length: 180 }, (_, i) => {
  const g = Number(i > 69)
  return {
    x: 1.65 * g + Math.sin(0.77 * i) + Math.cos(0.22 * i) * 0.55,
    y: 1.87 * g + Math.sin(0.55 * i) * 0.81 + Math.cos(0.13 * i) * 0.7,
  }
})
// The estimator standardizes its input columns in place.
const profileInput = () => ({
  columns: [Float64Array.from(rows, (r) => r.x), Float64Array.from(rows, (r) => r.y)],
  starts: 12,
  seed: 80,
  maxClasses: 2,
  varying: false,
  standardized: false,
})
describe('潜在剖面分析', () => {
  it.each([
    ['equal', 2],
    ['varying', 2],
    ['equal', 3],
    ['varying', 3],
  ] as const)('%s %i 类解的后验概率能重现拟合参数', (variance, selected) => {
    const input = {
      ...profileInput(),
      varying: variance === 'varying',
      maxClasses: selected,
      selected,
    }
    const { chosen } = estimateProfiles(input)
    const { k, posterior, prior, means, variances } = chosen
    const p = input.columns.length
    const pooled = new Float64Array(p)
    for (let c = 0; c < k; c++) {
      const weights = rows.map((_, i) => posterior[i * k + c])
      const count = weights.reduce((a, b) => a + b, 0)
      expect(count / rows.length).toBeCloseTo(prior[c], 12)
      input.columns.forEach((column, j) => {
        const index = c * p + j
        const mean = column.reduce((s, x, i) => s + weights[i] * x, 0) / count
        const ss = column.reduce((s, x, i) => s + weights[i] * (x - mean) ** 2, 0)
        expect(mean).toBeCloseTo(means[index], 12)
        if (variance === 'varying') expect(ss / count).toBeCloseTo(variances[index], 12)
        pooled[j] += ss / rows.length
      })
    }
    if (variance === 'equal') variances.forEach((v, i) => expect(v).toBeCloseTo(pooled[i % p], 12))
  })

  it.each([
    [
      'equal',
      -515.66202994,
      1067.67475783,
      1045.32405988,
      1045.50572987,
      0.80437968,
      60,
      0.5692712,
    ],
    ['varying', -515.1577579, 1077.0521274, 1048.3155157, 1048.5490915, 0.8237431, 57, 0.503542],
  ] as const)(
    '似然与后验匹配 R optim 的直接极大化结果 %s',
    (variance, ll, bic, aic, sabic, entropy, n, z) => {
      const fit = estimateProfiles({ ...profileInput(), varying: variance === 'varying' })
      const model = fit.candidates[1]
      expect(model.ll).toBeCloseTo(ll, 4)
      expect(model.bic).toBeCloseTo(bic, 4)
      expect(model.aic).toBeCloseTo(aic, 4)
      expect(model.sabic).toBeCloseTo(sabic, 4)
      expect(model.entropy).toBeCloseTo(entropy, 3)
      expect(model.minCount).toBe(n)
      expect(fit.chosen.posterior[fit.order[0]]).toBeCloseTo(z, 3)
      expect(fit.bestK).toBe(2)
      expect(model.repeated).toBeGreaterThan(1)
      expect(fit.chosen.prior[0] + fit.chosen.prior[1]).toBeCloseTo(1, 8)
    },
  )
  it('确定性拟合和标准化的雅可比修正，手选模型独立于最低 BIC', () => {
    const fit = estimateProfiles(profileInput())
    const standardized = estimateProfiles({ ...profileInput(), standardized: true })
    expect(fit.membership).toEqual(standardized.membership)
    expect(fit.candidates[1].ll).toBeCloseTo(
      standardized.candidates[1].ll -
        rows.length * fit.scales.reduce((sum, s) => sum + Math.log(s.sd), 0),
      8,
    )
    expect(estimateProfiles(profileInput()).chosen.posterior).toEqual(fit.chosen.posterior)
    const single = estimateProfiles({ ...profileInput(), selected: 1 })
    expect(single.chosen.k).toBe(1)
    expect(single.bestK).toBe(2)
    expect(single.candidates[0].parameters).toBe(4)
    expect(single.candidates[0].entropy).toBeNaN()
  })
  it('拒绝无变异的指标', () => {
    const input = profileInput()
    input.columns[1].fill(1)
    expect(() => estimateProfiles(input)).toThrow('变异')
  })
})
