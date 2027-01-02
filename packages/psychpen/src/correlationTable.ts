import { mean, std } from './core/base.ts'
import { tx } from './locale.ts'
import { cronbachAlpha } from './reliability.ts'
import { choice, invalidValue } from './validation.ts'

type Column = (number | null | undefined)[]

/**
 * Options for a combined table of descriptive statistics and correlations.
 *
 * 描述统计与相关合并表的设置。
 */
export interface CorrelationTableOptions {
  /**
   * Pearson's r (default) or Spearman's ρ. Both use unadjusted two-sided tests.
   *
   * Pearson r（默认）或 Spearman ρ，均采用未校正的双侧检验。
   */
  method?: 'pearson' | 'spearman'
  /**
   * Use cases complete across all table variables (default), or summarize each
   * column separately and correlate each pair on its own complete cases.
   *
   * 默认采用表中所有变量均有效的记录。成对删除时逐列描述，每对相关各用其完整记录。
   */
  missing?: 'listwise' | 'pairwise'
  /**
   * Show ones (default), leave the diagonal blank or use reliability coefficients.
   *
   * 对角线填 1（默认）、留空或列出信度系数。
   */
  diagonal?: 'one' | 'blank' | 'reliability'
  /**
   * Required only for a reliability diagonal, in table order. Supply a finite coefficient
   * no greater than 1, or at least two aligned, already keyed item columns for raw
   * Cronbach's α. Use null or undefined to skip a variable.
   *
   * 仅当对角线显示信度时提供，顺序同表中变量。每项可填不超过 1 的有限系数，或提供
   * 至少两列对齐的同向题目以估计未标准化的 Cronbach α。null 或 undefined 表示留空。
   */
  reliability?: (number | (number | null | undefined)[][] | null | undefined)[]
}

/**
 * Descriptive statistics, diagonal entries and distinct pairs at full precision.
 *
 * 保留完整精度的描述统计、对角线数值与不重复的变量对。
 */
export interface CorrelationTableResult {
  /**
   * One row per variable in input order.
   *
   * 每个变量一行，顺序同输入。
   */
  rows: {
    /**
     * Number of cases used for descriptive statistics.
     *
     * 描述统计的有效样本量。
     */
    n: number
    /**
     * Arithmetic mean, undefined without observations.
     *
     * 算术平均数，无观测时为 undefined。
     */
    mean?: number
    /**
     * Sample SD with divisor n − 1, undefined for fewer than two observations.
     *
     * 以 n − 1 为分母的样本标准差，观测不足两条时为 undefined。
     */
    sd?: number
    /**
     * One, a reliability coefficient or undefined for a blank cell.
     *
     * 1 或信度系数，留空时为 undefined。
     */
    diagonal?: number
    /**
     * Complete cases for estimated α. Absent for supplied coefficients.
     *
     * 估计 α 的完整样本量。直接提供系数时无此项。
     */
    alphaN?: number
  }[]
  /**
   * One result per pair, in ascending index order.
   *
   * 每对变量一项，按索引升序排列。
   */
  pairs: {
    /**
     * Zero-based index of the first variable.
     *
     * 第一个变量的索引，从 0 开始。
     */
    i: number
    /**
     * Zero-based index of the second variable, greater than i.
     *
     * 第二个变量的索引，从 0 开始且大于 i。
     */
    j: number
    /**
     * Number of complete pairs.
     *
     * 完整配对数。
     */
    n: number
    /**
     * Pearson's r or Spearman's ρ, undefined for an untestable pair.
     *
     * Pearson r 或 Spearman ρ，无法检验时为 undefined。
     */
    r?: number
    /**
     * Unadjusted two-sided p-value, undefined for an untestable pair.
     *
     * 未校正的双侧 p 值，无法检验时为 undefined。
     */
    p?: number
  }[]
}

export function tableRows(
  data: Column[],
  { missing = 'listwise', diagonal = 'one', reliability }: CorrelationTableOptions,
): CorrelationTableResult['rows'] {
  choice(diagonal, ['one', 'blank', 'reliability'])
  if (
    diagonal === 'reliability'
      ? !Array.isArray(reliability) ||
        reliability.length !== data.length ||
        !reliability.some((x) => x != null)
      : reliability !== undefined
  )
    throw new RangeError(
      tx(
        '请按变量顺序设置对角线信度，未指定的变量留空',
        'Align reliability entries with the variables. Leave unspecified entries blank.',
      ),
    )

  const complete =
    missing === 'listwise'
      ? Array.from(data[0], (_, i) => data.every((col) => Number.isFinite(col[i])))
      : undefined
  return data.map((column, j) => {
    const include = (i: number) => complete?.[i] ?? Number.isFinite(column[i])
    const values = column.filter((x, i): x is number => x != null && include(i))
    const n = values.length
    const summary = {
      n,
      mean: n ? mean(values) : undefined,
      sd: n > 1 ? std(values) : undefined,
    }
    const entry = reliability?.[j]
    if (entry == null) return { ...summary, diagonal: diagonal === 'one' ? 1 : undefined }
    if (typeof entry === 'number') {
      if (!Number.isFinite(entry) || entry > 1)
        throw new RangeError(
          tx('信度系数须为不超过 1 的有限数', 'Reliability must be finite and no greater than 1.'),
        )
      return { ...summary, diagonal: entry }
    }
    if (
      !Array.isArray(entry) ||
      entry.length < 2 ||
      entry.some((item) => !Array.isArray(item) || item.length !== column.length)
    )
      throw new RangeError(
        tx(
          '估计 α 至少需要两道题，且行数应与变量相同',
          'Estimating α requires at least two items aligned with the table variables.',
        ),
      )
    for (const item of entry)
      for (const x of item) if (x != null && !Number.isNaN(x) && !Number.isFinite(x)) invalidValue()
    const valid = column.map(
      (_, i) => include(i) && entry.every((item) => Number.isFinite(item[i])),
    )
    const items = entry.map((item) => item.filter((x, i): x is number => x != null && valid[i]))
    return { ...summary, diagonal: cronbachAlpha(items), alphaN: items[0].length }
  })
}
