import { chiSquare } from './categorical.ts'
import { mean } from './core/base.ts'
import { PearsonCorrTest } from './core/correlation/pearson.ts'
import { tx } from './locale.ts'
import { friedman } from './ranks.ts'
import { checkAlpha, columns } from './validation.ts'

function checkBinary(values: number[]) {
  if (values.some((v) => v !== 0 && v !== 1) || values.every((v) => v === values[0]))
    throw new RangeError(
      tx(
        '二分类列须同时包含 0 和 1，且无其他取值。',
        'Each binary column must contain both 0 and 1 and no other values.',
      ),
    )
}

/**
 * Compute the point-biserial correlation and a two-sided Pearson test. Positive r indicates a higher mean for code 1.
 *
 * 计算点二列相关并做 Pearson 双侧检验。正相关表示 1 组均值更高。
 *
 * @param x - At least three finite scores with nonzero variance.
 *
 * 至少三个有限分数，且分数须有变异。
 *
 * @param binary - Group codes in score order. Include both 0 and 1 and no other values.
 *
 * 按分数顺序配对的分组编码。只能取 0 和 1，且两组都要有观测。
 *
 * @param alpha - Significance level for the Fisher interval, strictly between 0 and 1. Defaults to 0.05.
 *
 * Fisher 置信区间的显著性水平，须大于 0 且小于 1，默认为 0.05。
 *
 * @returns The correlation test and group counts and means in code order (0, 1). The interval requires at least four pairs.
 *
 * 相关检验结果及按 0、1 排列的各组人数和均值。至少有四对观测时才给出置信区间。
 */
export function pointBiserial(x: number[], binary: number[], alpha = 0.05) {
  const n = columns([x, binary], 2, 3)
  checkAlpha(alpha)
  checkBinary(binary)
  const groups: [number[], number[]] = [[], []]
  for (let i = 0; i < n; i++) groups[binary[i]].push(x[i])
  const counts: [number, number] = [groups[0].length, groups[1].length]
  const means: [number, number] = [mean(groups[0]), mean(groups[1])]
  const { r, r2, t, p, ci, df } = new PearsonCorrTest(x, binary, alpha)
  return { r, r2, t, p, ci, df, alpha, n, counts, means }
}

/**
 * Compute signed φ. Reversing one variable’s coding flips the sign.
 *
 * 计算有向 φ 系数。反转一个变量的编码会改变符号。
 *
 * @param x - Row variable of `observed`. Both 0 and 1 must occur.
 *
 * `observed` 的行变量，须同时包含 0 和 1。
 *
 * @param y - Column variable paired with `x` by position. Both codes must occur. Rows and columns are ordered 0, 1.
 *
 * 与 `x` 逐项配对的列变量，须同时包含 0 和 1。列联表的行和列均按 0、1 排列。
 *
 * @returns The observed table, φ, the uncorrected Pearson χ² p-value (`p`) and the two-sided Fisher exact p-value (`fisherP`).
 *
 * 观测频数表、φ、未经连续性校正的 Pearson χ² 检验 p 值（`p`）和 Fisher 双侧精确检验 p 值（`fisherP`）。
 */
export function phiCorrelation(x: number[], y: number[]) {
  const n = columns([x, y], 2, 2)
  checkBinary(x)
  checkBinary(y)
  const observed = [
    [0, 0],
    [0, 0],
  ]
  for (let i = 0; i < n; i++) observed[x[i]][y[i]]++
  const test = chiSquare(observed)
  const { association } = test
  if (!association) throw new Error(tx('需要 2 × 2 列联表。', 'A 2 × 2 table is required.'))
  return { ...test, observed, association, phi: association.phi, fisherP: association.fisherP }
}

/**
 * Measure agreement in target rankings with Kendall’s W. Ties receive average ranks.
 *
 * 用 Kendall W 衡量各评分者对对象排序的一致性。并列值取平均秩。
 *
 * @param raters - At least two rater columns covering the same two or more targets in matching order. At least one rater must distinguish targets.
 *
 * 每名评分者一列，至少两列。各列按相同顺序列出至少两个对象的评分，至少一名评分者须给出不同分数。
 *
 * @returns Kendall’s `w`, `meanRanks` in target order and the tie-corrected Friedman χ² (`statistic`). Constant raters are retained.
 *
 * 和谐系数 `w`、按对象顺序排列的平均秩 `meanRanks` 和校正并列值的 Friedman χ²（`statistic`）。保留给所有对象相同分数的评分者。
 */
export function kendallW(raters: number[][]) {
  const targets = columns(raters, 2, 2)
  const constantRaters = raters.filter((scores) => scores.every((v) => v === scores[0])).length
  if (constantRaters === raters.length)
    throw new RangeError(
      tx(
        '所有评分者都给各对象相同的分数，无法计算 Kendall W。',
        'Kendall’s W is undefined when every rater gives all targets the same score.',
      ),
    )
  // Friedman ranks conditions within rows. Here each rater ranks the targets.
  const test = friedman(raters[0].map((_, i) => raters.map((scores) => scores[i])))
  const w = test.statistic / (raters.length * test.df)
  return { ...test, w, raters: raters.length, targets, constantRaters }
}

/**
 * Point-biserial correlation with group summaries.
 *
 * 点二列相关与分组汇总。
 */
export type PointBiserialResult = ReturnType<typeof pointBiserial>

/**
 * Signed φ with the observed table and tests.
 *
 * 有向 φ 系数、观测频数表和检验结果。
 */
export type PhiCorrelationResult = ReturnType<typeof phiCorrelation>

/**
 * Kendall’s W and the test of concordance.
 *
 * Kendall 和谐系数 W 与一致性检验结果。
 */
export type KendallWResult = ReturnType<typeof kendallW>
