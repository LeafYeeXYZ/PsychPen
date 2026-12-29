export * from './core/anova/index.ts'
export { ancova as fitAncova } from './core/anova/ancova.ts'
export * from './core/anova/factorial.ts'
export { manova as fitManova } from './core/anova/manova.ts'
export * from './core/anova/repeated.ts'
export * from './core/anova/welch.ts'

import { ancova as fitA } from './core/anova/ancova.ts'
import { factorial } from './core/anova/factorial.ts'
import { OneWayAnova, PeerAnova } from './core/anova/index.ts'
import { manova as fitM } from './core/anova/manova.ts'
import { pairedDifference, sphericity } from './core/anova/repeated.ts'
import { tx } from './locale.ts'
import { checkpoint, columns, groupCodes, vector, type Group } from './validation.ts'

export function oneWayAnova(values: number[], groups: Group[]) {
  vector(values, 3)
  groupCodes(groups, values.length)
  return new OneWayAnova(values, groups)
}

/** Use one column per condition, with participants in the same order. 每个条件一列，各列的被试顺序须一致。 */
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
 * Fit one between-subjects factor and one within-subjects factor, with one column per occasion.
 * 混合设计方差分析包含一个被试间因素和一个被试内因素，每个测量时点一列。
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

export async function ancova(y: number[], groups: Group[], controls: number[][]) {
  const n = columns([y, ...controls], 2, 3)
  const { levels, codes } = groupCodes(groups, n)
  if (levels.length > 60) throw new RangeError(tx('分组数最多为 60', 'At most 60 groups'))
  return { levels, ...(await fitA(codes, levels.length, controls, y, checkpoint)) }
}

/** Supply covariate columns for MANCOVA. 传入协变量列可进行多元协方差分析。 */
export async function manova(outcomes: number[][], groups: Group[], controls: number[][] = []) {
  const n = columns(outcomes, 2, 3)
  columns([...outcomes, ...controls])
  const { levels, codes } = groupCodes(groups, n)
  if (levels.length > 60) throw new RangeError(tx('分组数最多为 60', 'At most 60 groups'))
  return { levels, ...(await fitM(codes, levels.length, controls, outcomes, checkpoint)) }
}
