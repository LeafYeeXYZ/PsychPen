import { tx } from '../../locale.ts'
export * from './ks.ts'
export * from './levene.ts'

import { kurtosis, skewness } from '../base.ts'
import { z2p } from '../distribution/index.ts'

/**
 * Calculate the sample kurtosis and its z value and significance
 *
 * 计算样本峰度及其 z 值和显著性
 */
export class KurtosisTest {
  /**
	 * Calculate the sample kurtosis and its z value and significance
	 *
	 * 计算样本峰度及其 z 值和显著性
	 * @param data data to be calculated
	 * @example
	 * ```typescript

	 * const result = new KurtosisTest([5, 5, 6, 8, 5])
	 * console.log(result)
	 * ```
	 * @throws {Error} the length of data must be greater than 3
	 */
  data: number[]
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
 * Calculate the sample skewness and its z value and significance
 *
 * 计算样本偏度及其 z 值和显著性
 */
export class SkewnessTest {
  /**
	 * Calculate the sample skewness and its z value and significance
	 *
	 * 计算样本偏度及其 z 值和显著性
	 * @param data data to be calculated
	 * @example
	 * ```typescript

	 * const result = new SkewnessTest([1, 2, 3, 4, 5])
	 * console.log(result)
	 * ```
	 * @throws {Error} the length of data must be greater than 3
	 */
  data: number[]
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
