/**
 * Compare independent groups across several demographic variables and outcomes.
 *
 * 批量比较多个人口学变量各组在不同因变量上的差异。
 *
 * @module demographics
 */

import { OneWayAnova } from './core/anova/one.ts'
import { welchAnova } from './core/anova/welch.ts'
import { sum } from './core/base.ts'
import { centerGroups } from './core/center.ts'
import { sortGroupLabels } from './core/groups.ts'
import { squareUnit } from './core/moments.ts'
import { rankComparison, rankSummary } from './core/nonparam/rankTests.ts'
import { TwoSampleTTest, WelchTTest } from './core/ttest/index.ts'
import { sampleStats } from './core/ttest/inference.ts'
import { adjustPValues, type Correction } from './distributions.ts'
import { tx } from './locale.ts'
import { choice, invalidValue, type Group } from './validation.ts'

/**
 * Test and multiplicity settings for a batch of group comparisons.
 *
 * 批量组间比较的检验与多重校正设置。
 */
export interface DemographicOptions {
  /**
   * Use Welch tests by default, equal-variance tests with `standard`, or Mann–Whitney and Kruskal–Wallis tests with `rank`.
   *
   * 默认使用 Welch 检验。`standard` 假定方差相等，`rank` 使用 Mann–Whitney 和 Kruskal–Wallis 检验。
   */
  method?: 'welch' | 'standard' | 'rank'
  /**
   * Compare all pairs when at least three groups remain. Defaults to false. Each pair uses its own samples for a two-sided t or U test.
   *
   * 至少有三个有效组时是否做全部两两比较，默认不做。每对仅使用这两组的数据进行双侧 t 或 U 检验。
   */
  postHoc?: boolean
  /**
   * Adjust all planned overall tests together and each set of pairwise tests separately, including unavailable tests in the family size. Defaults to Holm.
   *
   * 整批总体检验一起校正，每个组合的两两比较分别校正。校正时计入无法计算的检验，默认使用 Holm 法。
   */
  correction?: Correction
}

/**
 * Test and effect size for a variable combination or a pair of groups.
 *
 * 一个变量组合或一对组别的检验与效应量。
 */
export interface DemographicTest {
  /**
   * Two groups give t or U, more groups give F or H.
   *
   * 两组报告 t 或 U，多组报告 F 或 H。
   */
  kind: 't' | 'welchT' | 'F' | 'welchF' | 'U' | 'H'
  /**
   * Signed t or first-group U for two groups, otherwise the omnibus statistic.
   *
   * 两组时为带方向的 t 或第一组的 U，多组时为总体检验统计量。
   */
  statistic: number
  /**
   * Degrees of freedom for t or H, or numerator degrees of freedom for F.
   *
   * t 或 H 的自由度，或 F 的分子自由度。
   */
  df?: number
  /**
   * Denominator degrees of freedom for F.
   *
   * F 的分母自由度。
   */
  df2?: number
  /**
   * For U only, true for exact inference when both sizes are below 50, false for the continuity-corrected normal approximation.
   *
   * 仅用于 U。两组样本量均小于 50 时为真，使用精确检验，否则使用连续性校正的正态近似。
   */
  exact?: boolean
  /**
   * Unadjusted p-value.
   *
   * 原始 p 值。
   */
  p: number
  /**
   * Adjusted p-value, equal to `p` if correction is disabled.
   *
   * 校正后 p 值。未启用校正时与 `p` 相同。
   */
  adjusted: number
  /**
   * Pooled Cohen’s d for t, sample η² for F (including Welch), rank-biserial correlation for U and rank ε² = H/(N − 1) for H.
   * Positive signed effects favor the first group.
   *
   * t 对应合并标准差计算的 Cohen’s d，F 对应样本 η²（均含 Welch 检验），U 对应秩二列相关，H 对应秩 ε² = H/(N − 1)。
   * 有方向的效应为正表示第一组偏高。
   */
  effect: number
}

/**
 * A comparison of two levels of the same grouping variable.
 *
 * 同一分组变量两个水平间的比较。
 */
export interface DemographicPair {
  /**
   * Zero-based index of the first group in `groups`.
   *
   * 第一组在 `groups` 中的索引，从 0 开始。
   */
  i: number
  /**
   * Zero-based index of the second group in `groups`.
   *
   * 第二组在 `groups` 中的索引，从 0 开始。
   */
  j: number
  /**
   * Two-sided test, omitted if unavailable.
   *
   * 双侧检验，无法计算时省略。
   */
  test?: DemographicTest
  /**
   * Explanation when the pair cannot be tested.
   *
   * 此组比较无法检验的原因。
   */
  reason?: string
}

/**
 * Descriptive statistics and inference for one grouping variable and one outcome.
 *
 * 一个分组变量与一个因变量的描述统计和检验结果。
 */
export interface DemographicResult {
  /**
   * Zero-based grouping column index.
   *
   * 分组列的索引，从 0 开始。
   */
  group: number
  /**
   * Zero-based outcome column index.
   *
   * 因变量列的索引，从 0 开始。
   */
  outcome: number
  /**
   * Groups with observations, sorted numerically for numeric labels and by Chinese collation with numeric ordering otherwise.
   *
   * 有观测的组别。数值标签按数值大小排列，其余按中文排序规则排列，内嵌数字按数值排序。
   */
  groups: {
    /**
     * Group label as text.
     *
     * 文本形式的组别标签。
     */
    label: string
    /**
     * Complete observations in this group.
     *
     * 组内有效样本量。
     */
    n: number
    /**
     * Arithmetic mean.
     *
     * 算术平均数。
     */
    mean: number
    /**
     * Sample standard deviation, NaN for a single observation.
     *
     * 样本标准差，仅有一条记录时为 NaN。
     */
    sd: number
  }[]
  /**
   * Overall test of group differences, omitted if unavailable.
   *
   * 组间差异的总体检验，无法计算时省略。
   */
  test?: DemographicTest
  /**
   * Explanation when the overall test is unavailable.
   *
   * 总体检验无法计算的原因。
   */
  reason?: string
  /**
   * Requested pairwise comparisons, empty for fewer than three groups.
   *
   * 所请求的两两比较，少于三组时为空。
   */
  pairs: DemographicPair[]
}

type Method = NonNullable<DemographicOptions['method']>

function split(
  labels: readonly (Group | null | undefined)[],
  values: readonly (number | null | undefined)[],
) {
  const buckets = new Map<string, number[]>()
  let numeric = true
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i],
      value = values[i]
    if (label == null || value == null) continue
    if (typeof label !== 'number') numeric = false
    const key = String(label)
    let group = buckets.get(key)
    if (!group) {
      if (buckets.size >= 60)
        throw new RangeError(
          tx(
            '每个组合最多支持 60 组，请选择分类变量',
            'At most 60 groups per combination. Select a categorical variable.',
          ),
        )
      group = []
      buckets.set(key, group)
    }
    group.push(value)
  }
  const names = sortGroupLabels(buckets.keys(), numeric)
  const samples = names.map((label) => buckets.get(label) ?? [])
  const groups = samples.map((data, i) => {
    const { mean, sd } = sampleStats(data)
    return { label: names[i], n: data.length, mean, sd }
  })
  return { samples, groups }
}

function compare(
  samples: number[][],
  method: Method,
  rank: ReturnType<typeof rankComparison>,
): DemographicTest {
  const [a, b] = samples
  if (method === 'rank') {
    if (samples.length === 2) {
      const { statistic, p, effect, exact } = rank(a, b)
      if (Number.isFinite(p)) return { kind: 'U', statistic, p, adjusted: p, effect, exact }
    } else {
      const { statistic, p, df } = rankSummary(samples, false)
      const n = samples.reduce((total, data) => total + data.length, 0)
      if (Number.isFinite(p))
        return { kind: 'H', statistic, p, adjusted: p, df, effect: statistic / (n - 1) }
    }
    throw new Error(
      tx('所有观测值相同，无法进行秩检验', 'All values are identical. Ranks cannot be compared.'),
    )
  }
  if (samples.length === 2) {
    const { t, df, p, cohenD } =
      method === 'welch' ? new WelchTTest(a, b) : new TwoSampleTTest(a, b)
    return {
      kind: method === 'welch' ? 'welchT' : 't',
      statistic: t,
      df,
      p,
      adjusted: p,
      effect: cohenD,
    }
  }
  // F and sample η² are scale invariant. Protect sums of squares at extreme scales.
  const unit = squareUnit(samples)
  const data = unit < 1e-120 || unit > 1e120 ? samples.map((s) => s.map((x) => x / unit)) : samples
  if (method === 'welch') {
    const { f, df1, df2, p, groups } = welchAnova(data)
    const { between } = centerGroups(data)
    const within = sum(groups.map(({ n, sd }) => (n - 1) * sd ** 2))
    return {
      kind: 'welchF',
      statistic: f,
      df: df1,
      df2,
      p,
      adjusted: p,
      effect: between / (between + within),
    }
  }
  const ordinary = new OneWayAnova(
    data.flat(),
    data.flatMap((sample, i) => sample.map(() => i)),
  )
  const { f, dfB, dfW, p, r2 } = ordinary
  return { kind: 'F', statistic: f, df: dfB, df2: dfW, p, adjusted: p, effect: r2 }
}

function adjust(rows: { test?: DemographicTest }[], correction: Correction) {
  const values = adjustPValues(
    rows.map((row) => row.test?.p ?? NaN),
    correction,
  )
  rows.forEach(({ test }, i) => {
    if (test) test.adjusted = values[i]
  })
}

/**
 * Test each grouping column against each outcome using complete observations for that combination.
 * With two groups, t tests need two observations per group. With more groups, Welch ANOVA requires positive variance in every group.
 *
 * 逐一检验各分组变量与各因变量的组合，每个组合只使用这两列均有效的记录。
 * 两组 t 检验要求每组至少两条记录，多组 Welch 方差分析要求各组方差均为正。
 *
 * @param groups - One or more grouping columns. Use finite numbers or nonempty strings. Labels with identical text identify the same group.
 *
 * 一列或多列分组变量，取有限数值或非空字符串。转为文本后相同的标签视为同一组。
 *
 * @param outcomes - One or more columns of finite scores in the same row order. Use null or undefined for missing entries in either input.
 *
 * 一列或多列有限数值，行序与分组列一致。两类输入中的缺失值均用 null 或 undefined 表示。
 *
 * @param options - Test family, post hoc comparisons and p-value adjustment.
 *
 * 检验类型、事后比较与 p 值校正设置。
 *
 * @returns Results in grouping column order, then outcome order. Unavailable tests retain group summaries and a reason.
 *
 * 先按分组列、再按因变量列的顺序返回结果。无法检验时保留各组描述统计并说明原因。
 *
 * @throws For invalid values, empty or unequal columns, invalid options, or over 1,000 combinations, 60 groups per combination or 10,000 post hoc pairs in total.
 *
 * 数值或选项无效、列为空或不等长、组合超过 1000 个、单个组合超过 60 组或事后比较总数超过 10000 对时抛出异常。
 */
export function demographicDifferences(
  groups: readonly (readonly (Group | null | undefined)[])[],
  outcomes: readonly (readonly (number | null | undefined)[])[],
  options: DemographicOptions = {},
): DemographicResult[] {
  const { method = 'welch', postHoc = false, correction = 'holm' } = options
  choice(method, ['welch', 'standard', 'rank'])
  choice(correction, ['none', 'holm', 'bonferroni', 'BH'])
  if (typeof postHoc !== 'boolean')
    throw new TypeError(tx('事后比较设置须为布尔值', 'Use a boolean for postHoc.'))
  const n = groups[0]?.length
  if (!n || !outcomes.length || [...groups, ...outcomes].some((col) => col.length !== n))
    throw new RangeError(
      tx(
        '请提供等长且非空的分组列与因变量列',
        'Supply nonempty grouping and outcome columns of equal length.',
      ),
    )
  if (groups.length * outcomes.length > 1000)
    throw new RangeError(
      tx(
        '分组变量与因变量的组合不能超过 1000 个',
        'At most 1,000 combinations of grouping variables and outcomes.',
      ),
    )
  for (const col of groups)
    for (const label of col)
      if (label != null && (typeof label === 'string' ? !label.length : !Number.isFinite(label)))
        throw new TypeError(
          tx(
            '组别标签须为非空文本或有限数值',
            'Use nonempty strings or finite numbers for group labels.',
          ),
        )
  for (const col of outcomes)
    for (const x of col) if (x != null && !Number.isFinite(x)) invalidValue()
  const rank = rankComparison(false)
  function run(data: number[][]) {
    if (data.length < 2)
      return { reason: tx('有效组别不足两组', 'Fewer than two groups with valid data.') }
    try {
      return { test: compare(data, method, rank) }
    } catch (e) {
      if (!(e instanceof Error)) throw e
      return { reason: e.message }
    }
  }
  const results: DemographicResult[] = []
  let count = 0
  for (const [group, labels] of groups.entries())
    for (const [outcome, values] of outcomes.entries()) {
      const { samples, groups: summary } = split(labels, values)
      const pairs: DemographicPair[] = []
      const k = samples.length
      if (postHoc && k > 2) {
        count += (k * (k - 1)) / 2
        if (count > 10000)
          throw new RangeError(
            tx(
              '事后比较总数不能超过 10000 对',
              'At most 10,000 post hoc pairs across all combinations.',
            ),
          )
        for (let i = 0; i < k - 1; i++)
          for (let j = i + 1; j < k; j++) pairs.push({ i, j, ...run([samples[i], samples[j]]) })
        adjust(pairs, correction)
      }
      results.push({ group, outcome, groups: summary, pairs, ...run(samples) })
    }
  adjust(results, correction)
  return results
}
