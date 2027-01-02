import { generator } from 'psychpen/distributions'
import { estimateProfiles, latentProfiles } from 'psychpen/profiles'
import { describe, expect, it } from 'vite-plus/test'

import { numericRows } from './datasets'

const rows = numericRows('NeuroCog', ['Speed', 'Attention', 'Memory', 'Verbal'])
// The estimator standardizes its input columns in place.
const profileInput = (indicators = 2) => ({
  columns: Array.from({ length: indicators }, (_, j) => Float64Array.from(rows, (r) => r[j])),
  starts: 12,
  seed: 80,
  maxClasses: 2,
  varying: false,
  standardized: false,
})
describe('潜在剖面分析', () => {
  it('指标整体平移后，标准化拟合的似然、类别和后验概率不变', () => {
    const n = 100
    const random = generator(4)
    const sample = Array.from({ length: 2 }, () =>
      Array.from({ length: n }, (_, i) => Math.floor(random() * 6) + (i < n / 2 ? 0 : 3)),
    )
    const original = latentProfiles(sample)
    const shifted = latentProfiles([sample[0].map((x) => x + 2 ** 50), sample[1]])
    // Each sample-standardized indicator has single-class ML variance (n − 1) / n.
    const ll = -n * (1 + Math.log((2 * Math.PI * (n - 1)) / n))
    expect(shifted.candidates[0].ll).toBeCloseTo(ll, 11)
    expect(shifted.candidates[0].bic).toBeCloseTo(-2 * ll + 4 * Math.log(n), 11)
    expect(shifted.candidates).toEqual(original.candidates)
    expect(shifted.bestK).toBe(3)
    expect(shifted.membership).toEqual(original.membership)
    expect(shifted.posterior).toEqual(original.posterior)
  })

  it.each([
    ['equal', 2],
    ['varying', 2],
    ['equal', 3],
    ['varying', 3],
  ] as const)('%s %i 类解的后验概率能重现拟合参数', (variance, selected) => {
    const input = {
      ...profileInput(4),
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
      -1872.17766526,
      3782.7778946,
      3758.35533051,
      3760.58913128,
      0.73078368,
      57,
      0.43152302,
    ],
    [
      'varying',
      -1870.96377557,
      3791.32799068,
      3759.92755115,
      3762.7995807,
      0.65572952,
      70,
      0.65986115,
    ],
  ] as const)(
    '似然与后验匹配 R optim 的直接极大化结果 %s',
    (variance, ll, bic, aic, sabic, entropy, n, posterior25) => {
      const fit = estimateProfiles({ ...profileInput(), varying: variance === 'varying' })
      const model = fit.candidates[1]
      expect(model.ll).toBeCloseTo(ll, 4)
      expect(model.bic).toBeCloseTo(bic, 4)
      expect(model.aic).toBeCloseTo(aic, 4)
      expect(model.sabic).toBeCloseTo(sabic, 4)
      expect(model.entropy).toBeCloseTo(entropy, 3)
      expect(model.minCount).toBe(n)
      expect(fit.chosen.posterior[24 * fit.chosen.k + fit.order[0]]).toBeCloseTo(posterior25, 3)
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
