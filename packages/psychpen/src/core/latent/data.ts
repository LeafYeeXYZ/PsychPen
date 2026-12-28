import { tx } from '../../locale.ts'
import { symmetric, type Matrix } from '../matrix.ts'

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

/** 使用跨组一致的坐标变换，保留等值约束。观测变量和标记题的量纲在输出时一起恢复。 */
export function standardize({ groups, sizes, estimator }: ModelInput) {
  const p = groups[0].length
  const ordinal = estimator === 'WLSMV' ? sizes.reduce((s, v) => s + v, 0) : 0
  // 每组各有观测均值和方差（有序题至少一个阈值）。提前拦截必然超出信息矩阵上限的输入。
  checkParameters((2 * p - ordinal) * groups.length)
  const center = Array<number>(p).fill(0),
    scale = Array<number>(p).fill(1)
  for (let i = ordinal; i < p; i++) {
    let start = NaN,
      sum = 0,
      count = 0
    for (const group of groups)
      for (const x of group[i])
        if (Number.isFinite(x)) {
          if (!count) start = x
          sum += x - start
          count++
        }
    const average = sum / count
    let ss = 0
    for (const group of groups)
      for (const x of group[i]) if (Number.isFinite(x)) ss += (x - start - average) ** 2
    const sd = Math.sqrt(ss / count)
    if (!(sd > 0 && Number.isFinite(sd)))
      throw new Error(tx('变量缺少变异或有效观测', 'Insufficient variation or valid observations'))
    center[i] = start + average
    scale[i] = sd
  }
  let pos = 0
  for (const size of sizes) {
    scale.push(scale[pos])
    center.push(0)
    pos += size
  }
  const data = groups.map((cols) =>
    cols.map((col, j) => (j < ordinal ? col : col.map((v) => (v - center[j]) / scale[j]))),
  )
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
