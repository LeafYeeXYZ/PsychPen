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
export {
  oneWayContrasts,
  type OneWayContrastOptions,
  type OneWayContrastResult,
  type OneWayContrastRow,
} from './core/anova/oneWayContrasts.ts'

import { ancova as fitA } from './core/anova/ancova.ts'
import { factorial } from './core/anova/factorial.ts'
import { OneWayAnova, PeerAnova } from './core/anova/index.ts'
import { manova as fitM } from './core/anova/manova.ts'
import { pairedDifference, sphericity } from './core/anova/repeated.ts'
import { tx } from './locale.ts'
import { checkpoint, columns, groupCodes, vector, type Group } from './validation.ts'

/**
 * Compare independent group means using a pooled within-group variance.
 *
 * 用合并组内方差比较各独立组的均值。
 *
 * @param values - At least three finite outcome values in total.
 *
 * 各组共需至少三个观测值，且均为有限数。
 *
 * @param groups - One label per observation, with at least two distinct groups.
 *
 * 每条观测对应一个组别标签，至少分成两组。
 *
 * @returns An ANOVA model with group means in `groupsMean`, ordered by the sorted labels in `groups`.
 *
 * 方差分析模型。各组均值 `groupsMean` 按 `groups` 中排序后的标签排列。
 */
export function oneWayAnova(values: number[], groups: Group[]) {
  vector(values, 3)
  groupCodes(groups, values.length)
  return new OneWayAnova(values, groups)
}

/**
 * Compare condition means for the same participants.
 *
 * 比较同一批被试在不同条件下的均值。
 *
 * @param samples - One column per condition, with at least two conditions and two participants in matching row order.
 *
 * 每个条件一列，各列按被试对齐。至少需要两个条件和两名被试。
 *
 * @returns The overall F test plus unadjusted paired t tests in `pairs`. With three or more conditions,
 * `sphericity` includes Mauchly’s test and Greenhouse–Geisser and Huynh–Feldt corrections.
 *
 * 总体 F 检验和未经多重比较校正的配对 t 检验（`pairs`）。三个及以上条件时，`sphericity` 还给出
 * Mauchly 球形性检验和 Greenhouse–Geisser、Huynh–Feldt 校正结果。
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
 * Fit a two-way between-subjects ANOVA. Every cell needs data and residual degrees of freedom must be positive.
 *
 * 拟合双因素组间方差分析模型。每种水平组合都要有观测值，且残差自由度须大于零。
 *
 * @param values - One outcome per observation.
 *
 * 每条观测的因变量值。
 *
 * @param factorA - Factor A labels in observation order, with at least two levels.
 *
 * 按观测顺序排列的因素 A 标签，至少两个水平。
 *
 * @param factorB - Factor B labels in the same order, with at least two levels.
 *
 * 按相同顺序排列的因素 B 标签，至少两个水平。
 *
 * @returns `main` lists tests of A, B and their interaction, in that order.
 * `simple` tests B at each level of A, then A at each level of B.
 *
 * `main` 依次给出因素 A、因素 B 的主效应及其交互作用检验。
 * `simple` 先在 A 的各水平下检验 B 的简单效应，再在 B 的各水平下检验 A 的简单效应。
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
 * Test whether changes across conditions differ by group.
 *
 * 用混合设计方差分析检验各组在不同条件下的变化是否有差异。
 *
 * @param samples - One column per condition in the same participant order. Supply at least two conditions.
 *
 * 每个条件一列，各列按被试对齐。至少需要两个条件。
 *
 * @param group - One label per participant. Supply at least two groups of at least two participants each.
 *
 * 每名被试对应一个组别标签，至少两组，每组至少两人。
 *
 * @returns `main` lists tests of group, condition and their interaction. `simple` compares conditions within groups and groups within conditions.
 *
 * `main` 依次检验组别、条件及其交互作用。`simple` 在各组内比较条件，并在各条件下比较组别。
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
 * Compare group means after adjusting for covariates.
 *
 * 控制协变量后比较各组均值。
 *
 * @param y - One outcome per observation. The sample size must exceed the number of groups plus the number of covariates.
 *
 * 每条观测的因变量值。样本量须大于组数与协变量数之和。
 *
 * @param groups - One label per observation for 2 to 60 groups.
 *
 * 每条观测对应一个组别标签，共 2 至 60 组。
 *
 * @param controls - One or more covariate columns aligned with `y`.
 *
 * 至少一列协变量，须与 `y` 按行对齐。
 *
 * @returns Group tests and pairwise contrasts. `means` gives raw group means and adjusted means at the overall covariate means.
 *
 * 组间检验及两两比较。`means` 给出各组的原始均值，以及将各协变量固定在全样本均值时的校正均值。
 */
export async function ancova(y: number[], groups: Group[], controls: number[][]) {
  const n = columns([y, ...controls], 2, 3)
  const { levels, codes } = groupCodes(groups, n)
  if (levels.length > 60) throw new RangeError(tx('分组数最多为 60', 'At most 60 groups'))
  return { levels, ...(await fitA(codes, levels.length, controls, y, checkpoint)) }
}

/**
 * Compare groups on multiple outcomes. The residual degrees of freedom must be at least the number of outcomes.
 *
 * 同时比较各组在多个因变量上的差异。残差自由度须不少于因变量数。
 *
 * @param outcomes - At least two outcome columns with matching row order.
 *
 * 至少两列因变量，各列观测顺序须一致。
 *
 * @param groups - One label per observation for 2 to 60 groups.
 *
 * 每条观测对应一个组别标签，共 2 至 60 组。
 *
 * @param controls - Aligned covariate columns for MANCOVA. Omit for MANOVA.
 *
 * 多元协方差分析所用的协变量列，须与因变量按行对齐。多元方差分析时省略。
 *
 * @returns `mult` gives the joint tests and `uni` gives the individual tests in outcome order.
 *
 * `mult` 给出联合检验结果，`uni` 按因变量顺序列出各自的单独检验结果。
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
