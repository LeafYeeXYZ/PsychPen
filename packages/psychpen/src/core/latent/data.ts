import { tx } from '../../locale.ts'
import { symmetric, type Matrix } from '../matrix.ts'
import { standardizedGroups } from '../moments.ts'

export type Estimator = 'ML' | 'MLR' | 'WLSMV'
/** @inline */
export type Columns = Float64Array[]
export type Edge = [number, number]
export interface ModelInput {
  groups: Columns[]
  sizes: number[]
  estimator: Estimator
  fiml: boolean
}
export interface CfaInput extends ModelInput {
  kind: 'cfa'
  meanStructure?: boolean
  compare: boolean
  steps: number[]
}
export interface SemInput extends ModelInput {
  kind: 'sem'
  paths: Edge[]
  covariances: Edge[]
  effects: number[][][]
  B: number
  seed: number
}
export type LatentInput = CfaInput | SemInput
export interface Moments {
  n: number
  mean: number[]
  cov: Matrix
  cuts: Matrix
}

export function checkParameters(k: number) {
  if (k * k > 2_000_000)
    throw new Error(
      tx(
        '待估参数过多，请减少组数、指标或路径后重试',
        'Too many parameters. Reduce the number of groups, indicators or paths',
      ),
    )
}

/**
 * Standardize continuous variables on a common scale to preserve cross-group equality constraints.
 * 对各组的连续变量使用统一的标准化尺度，以保留组间相等约束。
 */
export function standardize({ groups, sizes, estimator }: ModelInput) {
  const p = groups[0].length
  const ordinal = estimator === 'WLSMV' ? sizes.reduce((s, v) => s + v, 0) : 0
  // Each group needs at least one threshold per ordinal item and two moments per continuous variable.
  checkParameters((2 * p - ordinal) * groups.length)
  const center = Array<number>(p).fill(0),
    scale = Array<number>(p).fill(1)
  const data = groups.map((cols) => cols.slice())
  for (let i = ordinal; i < p; i++) {
    const result = standardizedGroups(groups.map((group) => group[i]))
    if (!result)
      throw new Error(tx('变量缺少变异或有效观测', 'Insufficient variation or valid observations'))
    center[i] = result.mean
    scale[i] = result.sd
    for (let g = 0; g < data.length; g++) data[g][i] = result.columns[g]
  }
  let pos = 0
  for (const size of sizes) {
    scale.push(scale[pos])
    center.push(0)
    pos += size
  }
  return { data, p, ordinal, center, scale, n: data.reduce((s, cols) => s + cols[0].length, 0) }
}
export type Data = ReturnType<typeof standardize>

export function moments(columns: Columns, idx: number[], rows: number[] | Uint32Array) {
  const n = rows.length
  const mean = idx.map((i) => {
    const x = columns[i]
    let s = 0
    for (const r of rows) s += x[r]
    return s / n
  })
  const cov = symmetric(idx.length, (i, j) => {
    const x = columns[idx[i]],
      y = columns[idx[j]]
    let s = 0
    for (const r of rows) s += (x[r] - mean[i]) * (y[r] - mean[j])
    return s / n
  })
  return { mean, cov, n }
}
