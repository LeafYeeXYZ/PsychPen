/**
 * Compare group and condition means in independent, repeated-measures and mixed designs, with optional covariates.
 *
 * 比较独立组、重复测量或混合设计中的均值，支持协变量校正。
 *
 * @module anova
 */

export {
  OneWayAnova,
  PeerAnova,
  type BonferroniResult,
  type ScheffeResult,
  type TukeyResult,
} from './core/anova/index.ts'
export type { Factor as AnovaFactor } from './core/anova/design.ts'
export { ancova as fitAncova } from './core/anova/ancova.ts'
export { factorial } from './core/anova/factorial.ts'
export { manova as fitManova } from './core/anova/manova.ts'
export { pairedDifference, sphericity } from './core/anova/repeated.ts'
export { welchAnova } from './core/anova/welch.ts'

import { ancova as fitA } from './core/anova/ancova.ts'
import { factorial } from './core/anova/factorial.ts'
import { OneWayAnova, PeerAnova } from './core/anova/index.ts'
import { manova as fitM } from './core/anova/manova.ts'
import { pairedDifference, sphericity } from './core/anova/repeated.ts'
import { tx } from './locale.ts'
import { checkpoint, columns, groupCodes, vector, type Group } from './validation.ts'

/**
 * Compare the means of two or more independent groups. Supply one group label per observation.
 * `groupsMean` lists the means in the order of the sorted labels in `groups`.
 *
 * 用单因素方差分析比较两个或更多独立组的均值。每条观测对应一个组别标签。
 * `groupsMean` 按 `groups` 中排序后的标签顺序列出各组均值。
 */
export function oneWayAnova(values: number[], groups: Group[]) {
  vector(values, 3)
  groupCodes(groups, values.length)
  return new OneWayAnova(values, groups)
}

/**
 * Compare means across repeated measurements. Supply one column per condition in the same participant order.
 * `pairs` gives unadjusted paired t-tests. With three or more conditions, `sphericity` gives Mauchly’s test
 * and the Greenhouse–Geisser and Huynh–Feldt corrections.
 *
 * 比较同一批被试在不同条件下的均值。每个条件一列，各列被试顺序须一致。
 * `pairs` 给出未经多重比较校正的两两配对 t 检验。三个及以上条件时，`sphericity` 还给出 Mauchly 球形性检验
 * 和 Greenhouse–Geisser、Huynh–Feldt 校正结果。
 */
export function repeatedMeasuresAnova(samples: number[][]) {
  columns(samples, 2, 2)
  const model = new PeerAnova(samples)
  const distances = samples.map(() => new Float64Array(model.k))
  const pairs = []
  for (let i = 0; i < model.k - 1; i++)
    for (let j = i + 1; j < model.k; j++) {
      const pair = pairedDifference(samples[i], samples[j])
      distances[i][j] = distances[j][i] = pair.variance
      pairs.push({ i, j, ...pair })
    }
  return {
    model,
    f: model.f,
    p: model.p,
    pairs,
    sphericity: model.k > 2 ? sphericity(distances, model.n, model.f) : undefined,
  }
}

function checkSize(k: number, m: number) {
  if (k * m * (k + m - 2) > 20000)
    throw new RangeError(tx('两两比较超过 10000 对', 'Over 10,000 pairwise comparisons'))
}

/**
 * `main` lists the tests for factor A, factor B and their interaction, in that order.
 * `simple` tests B at each level of A, then A at each level of B.
 * Every combination of factor levels needs data and the residual degrees of freedom must be positive.
 *
 * `main` 依次给出因素 A、因素 B 的主效应及其交互作用检验。
 * `simple` 先在 A 的各水平下检验 B 的简单效应，再在 B 的各水平下检验 A 的简单效应。
 * 每种水平组合都要有观测值，且残差自由度须大于零。
 */
export async function twoWayAnova(values: number[], factorA: Group[], factorB: Group[]) {
  vector(values)
  const a = groupCodes(factorA, values.length),
    b = groupCodes(factorB, values.length)
  checkSize(a.levels.length, b.levels.length)
  const cells = a.levels.map(() => b.levels.map(() => Array<number>()))
  values.forEach((v, i) => cells[a.codes[i]][b.codes[i]].push(v))
  if (
    values.length <= a.levels.length * b.levels.length ||
    cells.some((row) => row.some((cell) => !cell.length))
  )
    throw new RangeError(
      tx('请检查空单元格与残差自由度', 'Each cell needs data and the residual df must be positive'),
    )
  return {
    levelsA: a.levels,
    levelsB: b.levels,
    ...(await factorial(cells, false, checkpoint, values[0])),
  }
}

/**
 * Test whether changes across conditions differ by group. Supply one column per condition,
 * with participants in the same order, and one group label per participant. Each group needs at least two participants.
 *
 * 用混合设计方差分析检验各组在不同条件下的变化是否有差异。每个条件一列，各列被试顺序须一致。
 * 每名被试对应一个组别标签，每组至少两人。
 */
export async function mixedAnova(samples: number[][], group: Group[]) {
  const n = columns(samples, 2, 2)
  const { levels, codes } = groupCodes(group, n)
  checkSize(levels.length, samples.length)
  const cells = levels.map(() => samples.map(() => Array<number>()))
  samples.forEach((col, j) => col.forEach((v, i) => cells[codes[i]][j].push(v)))
  if (cells.some((row) => row[0].length < 2))
    throw new RangeError(tx('每组至少两人', 'Each group needs at least two participants'))
  return { levels, ...(await factorial(cells, true, checkpoint, samples[0][0])) }
}

/**
 * Compare group means after adjusting for one or more covariates. Supply one column per covariate.
 * `means` gives each group’s raw mean and its adjusted mean at the overall covariate means.
 *
 * 控制一个或多个协变量后比较各组均值。每个协变量占一列。
 * `means` 给出各组的原始均值，以及将各协变量固定在全样本均值时的校正均值。
 */
export async function ancova(y: number[], groups: Group[], controls: number[][]) {
  const n = columns([y, ...controls], 2, 3)
  const { levels, codes } = groupCodes(groups, n)
  if (levels.length > 60) throw new RangeError(tx('分组数最多为 60', 'At most 60 groups'))
  return { levels, ...(await fitA(codes, levels.length, controls, y, checkpoint)) }
}

/**
 * Compare groups on at least two outcomes, one column per outcome. Add covariate columns for MANCOVA.
 * `mult` gives the joint tests and `uni` gives the test for each outcome.
 *
 * 同时比较各组在至少两个因变量上的差异，每个因变量占一列。传入协变量列可做多元协方差分析。
 * `mult` 给出联合检验结果，`uni` 给出各因变量的单独检验结果。
 */
export async function manova(outcomes: number[][], groups: Group[], controls: number[][] = []) {
  const n = columns(outcomes, 2, 3)
  columns([...outcomes, ...controls])
  const { levels, codes } = groupCodes(groups, n)
  if (levels.length > 60) throw new RangeError(tx('分组数最多为 60', 'At most 60 groups'))
  return { levels, ...(await fitM(codes, levels.length, controls, outcomes, checkpoint)) }
}
export {
  factorialAnova,
  factorialRepeatedMeasuresAnova,
  type FactorialOptions,
  type RepeatedDesign,
} from './core/anova/multiFactor.ts'
