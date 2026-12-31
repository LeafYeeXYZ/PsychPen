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
 * Correlate numeric scores with 0/1 membership for at least three complete pairs.
 * Counts and means follow codes 0, 1. Positive r indicates a higher mean for code 1.
 * The two-sided Pearson test includes a Fisher interval from four pairs onward.
 *
 * 用至少三对完整观测计算数值变量与 0/1 分组的点二列相关。
 * 人数和均值按 0、1 排列，正相关表示 1 组均值更高。
 * 使用 Pearson 双侧检验，至少四对时给出 Fisher 置信区间。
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
 * Compute signed φ for two 0/1 columns. Rows of `observed` follow x and columns follow y,
 * both ordered 0, 1. Reversing one coding flips the sign. `p` is the uncorrected Pearson
 * chi-square p-value and `fisherP` is the two-sided Fisher exact p-value.
 *
 * 计算两个 0/1 变量的有向 φ 系数。`observed` 的行对应 x，列对应 y，均按 0、1 排列。
 * 反转一个变量的编码会改变符号。`p` 为未经连续性校正的 Pearson 卡方检验 p 值，
 * `fisherP` 为 Fisher 双侧精确检验 p 值。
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
 * Measure agreement in the ordering of targets with Kendall’s W (`w`). Supply at least two rater columns,
 * each with at least two targets in the same order. Ties receive average ranks.
 * `meanRanks` follows target order. `statistic` is the tie-corrected Friedman χ².
 * Constant raters are retained, but at least one rater must distinguish targets.
 *
 * 用 Kendall W（`w`）衡量对各对象排序的一致性。每列一名评分者，至少两列，每列按相同顺序列出至少两个对象。
 * 并列时取平均秩，`meanRanks` 按对象顺序排列，`statistic` 为校正并列值的 Friedman χ²。
 * 保留给所有对象相同分数的评分者，但至少一名评分者须给出不同分数。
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
