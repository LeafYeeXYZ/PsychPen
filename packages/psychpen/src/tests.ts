export * from './core/ttest/index.ts'
export * from './core/nonparam/index.ts'
export { shapiroWilk as createShapiroWilk } from './core/nonparam/shapiro.ts'

import { KurtosisTest, SkewnessTest, OneSampleKSTest, LeveneTest } from './core/nonparam/index.ts'
import { shapiroWilk as create } from './core/nonparam/shapiro.ts'
import {
  OneSampleTTest,
  PeerSampleTTest,
  TwoSampleTTest,
  WelchTTest,
  type Alternative,
} from './core/ttest/index.ts'
import { tx } from './locale.ts'
import { vector, columns, checkAlpha } from './validation.ts'

export interface TTestOptions {
  /** Null mean or difference, default 0. */
  mu?: number
  /** Significance level, default 0.05. */
  alpha?: number
  alternative?: Alternative
}
export function oneSampleTTest(x: number[], { mu = 0, alpha, alternative }: TTestOptions = {}) {
  vector(x, 2)
  return new OneSampleTTest(x, mu, alternative, alpha)
}

export function pairedTTest(
  x: number[],
  y: number[],
  { mu, alpha, alternative }: TTestOptions = {},
) {
  columns([x, y], 2, 2)
  return new PeerSampleTTest(x, y, alternative, mu, alpha)
}

export function independentTTest(
  x: number[],
  y: number[],
  { mu, alpha, alternative }: TTestOptions = {},
) {
  vector(x, 2)
  vector(y, 2)
  return new TwoSampleTTest(x, y, alternative, mu, alpha)
}

export function welchTTest(
  x: number[],
  y: number[],
  { mu, alpha, alternative }: TTestOptions = {},
) {
  vector(x, 2)
  vector(y, 2)
  return new WelchTTest(x, y, alternative, mu, alpha)
}

export function shapiroWilk(x: number[]) {
  vector(x, 3)
  return create()(x)
}

/** One-sample Kolmogorov–Smirnov normality test. */
export function kolmogorovSmirnov(x: number[], alpha = 0.05) {
  checkAlpha(alpha)
  vector(x, 3)
  return new OneSampleKSTest(x, alpha)
}

export function skewnessTest(x: number[]) {
  vector(x, 3)
  return new SkewnessTest(x)
}
export function kurtosisTest(x: number[]) {
  vector(x, 4)
  return new KurtosisTest(x)
}

export function levene(
  values: number[],
  groups: (string | number)[],
  center: 'mean' | 'median' = 'mean',
) {
  vector(values, 2)
  if (values.length !== groups.length)
    throw new RangeError(tx('每个观测须有分组', 'Supply one group per observation'))
  return new LeveneTest(values, groups, center)
}
