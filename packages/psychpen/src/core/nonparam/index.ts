import { tx } from '../../locale.ts'
export * from './ks.ts'
export * from './levene.ts'

import { kurtosis, skewness } from '../base.ts'
import { z2p } from '../distribution/index.ts'

/**
 * Two-sided z test for zero excess kurtosis using the approximate standard error √(24/n).
 *
 * 用近似标准误 √(24/n) 对超额峰度是否为零做双侧 z 检验。
 */
export class KurtosisTest {
  /**
   * Original observations in input order.
   *
   * 按输入顺序排列的原始观测值。
   */
  data: number[]
  /**
   * Compute excess kurtosis and test it against zero.
   *
   * 计算超额峰度并检验其是否为零。
   *
   * @param data - At least four finite observations with positive sample variance.
   *
   * 至少四个有限观测值，样本方差须为正。
   */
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
  /**
   * Excess kurtosis, the fourth standardized moment minus three.
   *
   * 超额峰度，即四阶标准化矩减 3。
   */
  kurtosis: number
  /**
   * Signed z statistic for the test.
   *
   * 带符号的 z 检验统计量。
   */
  z: number
  /**
   * Two-sided p-value under the standard normal approximation.
   *
   * 按标准正态分布近似计算的双侧 p 值。
   */
  p: number
}

/**
 * Two-sided z test for zero skewness using the approximate standard error √(6/n).
 *
 * 用近似标准误 √(6/n) 对偏度是否为零做双侧 z 检验。
 */
export class SkewnessTest {
  /**
   * Original observations in input order.
   *
   * 按输入顺序排列的原始观测值。
   */
  data: number[]
  /**
   * Compute skewness and test it against zero.
   *
   * 计算偏度并检验其是否为零。
   *
   * @param data - At least four finite observations with positive sample variance.
   *
   * 至少四个有限观测值，样本方差须为正。
   */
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
  /**
   * Skewness, the third standardized moment.
   *
   * 偏度，即三阶标准化矩。
   */
  skewness: number
  /**
   * Signed z statistic for the test.
   *
   * 带符号的 z 检验统计量。
   */
  z: number
  /**
   * Two-sided p-value under the standard normal approximation.
   *
   * 按标准正态分布近似计算的双侧 p 值。
   */
  p: number
}
