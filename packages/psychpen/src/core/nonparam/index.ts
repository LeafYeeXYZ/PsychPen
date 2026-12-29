import { tx } from '../../locale.ts'
export * from './ks.ts'
export * from './levene.ts'

import { kurtosis, skewness } from '../base.ts'
import { z2p } from '../distribution/index.ts'

/**
 * Two-sided z test for zero excess kurtosis using the approximate standard error √(24/n).
 * 用近似标准误 √(24/n) 对超额峰度是否为零做双侧 z 检验。
 */
export class KurtosisTest {
  data: number[]
  /** @param data - At least four observations with nonzero variance. 至少四个观测值，且样本方差非零。 */
  constructor(data: number[]) {
    this.data = data
    const n = data.length
    if (n < 4) {
      throw new Error(
        tx(
          '峰度和偏度检验至少需要四条有效记录',
          'Kurtosis and skewness tests require at least four valid observations',
        ),
      )
    }
    this.kurtosis = kurtosis(data)
    if (!Number.isFinite(this.kurtosis))
      throw new Error(
        tx(
          '样本缺少变异，无法检验峰度或偏度',
          'Kurtosis and skewness require variation in the sample',
        ),
      )
    this.z = this.kurtosis / Math.sqrt(24 / n)
    this.p = z2p(-Math.abs(this.z)) * 2
  }
  kurtosis: number
  z: number
  p: number
}

/**
 * Two-sided z test for zero skewness using the approximate standard error √(6/n).
 * 用近似标准误 √(6/n) 对偏度是否为零做双侧 z 检验。
 */
export class SkewnessTest {
  data: number[]
  /** @param data - At least four observations with nonzero variance. 至少四个观测值，且样本方差非零。 */
  constructor(data: number[]) {
    this.data = data
    const n = data.length
    if (n < 4) {
      throw new Error(
        tx(
          '峰度和偏度检验至少需要四条有效记录',
          'Kurtosis and skewness tests require at least four valid observations',
        ),
      )
    }
    this.skewness = skewness(data)
    if (!Number.isFinite(this.skewness))
      throw new Error(
        tx(
          '样本缺少变异，无法检验峰度或偏度',
          'Kurtosis and skewness require variation in the sample',
        ),
      )
    this.z = this.skewness / Math.sqrt(6 / n)
    this.p = z2p(-Math.abs(this.z)) * 2
  }
  skewness: number
  z: number
  p: number
}
