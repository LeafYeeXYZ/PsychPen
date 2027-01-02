/**
 * Screen questionnaire responses for unusual patterns and failed checks.
 *
 * 根据作答模式和核查条件筛查问卷。
 *
 * @module screening
 */
import { std } from './core/base.ts'
import { tx } from './locale.ts'
import { invalidValue } from './validation.ts'

type Score = number | null | undefined

/**
 * An attention check aligned with the response rows.
 *
 * 与问卷行顺序一致的注意力检测题。
 */
export interface AttentionCheck {
  /**
   * Answers in row order. Missing answers fail the check.
   *
   * 按行排列的作答。漏答视为未通过。
   */
  responses: readonly (number | string | null | undefined)[]
  /**
   * Required answer. Compare numbers and text by their exact string representations.
   *
   * 指定答案。数值与文本按转换后的字符串精确比较。
   */
  expected: number | string
}

/**
 * Criteria for flagging a response. A row can meet multiple criteria.
 *
 * 作答标记条件，同一行可命中多项。
 */
export interface ScreeningOptions {
  /**
   * Flag runs of at least this length (2 through the item count). Defaults to the item count.
   *
   * 连续相同作答达到此长度时标记。取值为 2 至题目数，默认等于题目数。
   */
  minRun?: number
  /**
   * Flag a within-person sample SD at or below this nonnegative cutoff. Omit to skip this check.
   *
   * 个体内样本标准差不高于此非负阈值时标记。省略时不按标准差标记。
   */
  maxSD?: number
  /**
   * Flag missing proportions at or above this threshold in (0, 1]. Defaults to 1.
   *
   * 缺失比例达到此值时标记，取值为 (0, 1]，默认为 1。
   */
  missingRate?: number
  /**
   * Flag every member of an exact match on all items. Only complete rows qualify. Defaults to true.
   *
   * 标记所有题目作答完全相同的各行。只比较无缺失的记录，默认启用。
   */
  duplicates?: boolean
  /**
   * Additional checks. Providing them does not add items to the run, SD or missingness calculations.
   *
   * 额外核查的注意力检测题。指定这些题目不会自动将它们加入连续同答、标准差或缺失率的计算。
   */
  attention?: readonly AttentionCheck[]
  /**
   * Elapsed times in row order. Flag missing values and times outside the inclusive bounds.
   *
   * 按行排列的作答时长，标记缺失及超出范围的时长，边界值视为合格。
   */
  duration?: readonly (number | null | undefined)[]
  /**
   * Minimum time in the duration column’s units. Defaults to zero.
   *
   * 最短时长，与时长列同单位，默认为零。
   */
  minTime?: number
  /**
   * Maximum time in the same units, at least the minimum. No upper limit by default.
   *
   * 最长时长，单位同上，不得低于最短时长，默认无上限。
   */
  maxTime?: number
}

/**
 * Diagnostics for one respondent.
 *
 * 一名被试的筛查结果。
 */
export interface ScreeningRow {
  /**
   * Longest run of identical answers. Missing items break a run.
   *
   * 最长连续相同作答题数，缺失会中断连续作答。
   */
  longestRun: number
  /**
   * Sample SD across answered items, undefined for fewer than two answers.
   *
   * 已答题目的样本标准差，作答不足两题时为 undefined。
   */
  sd?: number
  /**
   * Fraction of items missing.
   *
   * 缺失题数占比。
   */
  missingRate: number
  /**
   * One-based indices of failed checks in the attention list.
   *
   * 未通过的注意力检测题在检测列表中的序号，从 1 开始。
   */
  failedChecks: number[]
  /**
   * First row number of the duplicate set, starting at 1, including on the first match itself.
   *
   * 重复组首行行号，从 1 开始。首行自身也记录该行号。
   */
  duplicateGroup?: number
  /**
   * Criteria met. An empty list means no flags.
   *
   * 命中的条件，空列表表示无标记。
   */
  flags: ('run' | 'sd' | 'missing' | 'attention' | 'duration' | 'duplicate')[]
}

function validate(items: readonly (readonly Score[])[], options: ScreeningOptions) {
  const {
    minRun = items.length,
    maxSD,
    missingRate = 1,
    duration,
    minTime,
    maxTime,
    attention = [],
  } = options
  if (items.length < 2 || !items[0].length)
    throw new RangeError(
      tx('至少选择两道题且保留一行数据', 'Select at least two items and retain at least one row.'),
    )
  const n = items[0].length
  if (
    items.some((x) => x.length !== n) ||
    (duration && duration.length !== n) ||
    attention.some((x) => x.responses.length !== n)
  )
    throw new RangeError(tx('各列行数须相同', 'Columns must have the same length.'))
  if (!Number.isInteger(minRun) || minRun < 2 || minRun > items.length)
    throw new RangeError(
      tx(
        '连续同答阈值须为 2 至题目数之间的整数',
        'The run cutoff must be an integer from 2 to the number of items.',
      ),
    )
  if (!(missingRate > 0 && missingRate <= 1) || !Number.isFinite(missingRate))
    throw new RangeError(
      tx(
        '缺失率阈值须大于 0 且不超过 100%',
        'The missingness cutoff must be above 0% and at most 100%.',
      ),
    )
  if (maxSD !== undefined && (!Number.isFinite(maxSD) || maxSD < 0))
    throw new RangeError(tx('标准差阈值须为非负数', 'The SD cutoff must be nonnegative.'))
  if ((minTime !== undefined || maxTime !== undefined) && !duration)
    throw new RangeError(tx('设置时长范围时须提供时长列', 'Time limits require a duration column.'))
  if (
    [minTime, maxTime].some((v) => v !== undefined && (!Number.isFinite(v) || v < 0)) ||
    (minTime !== undefined && maxTime !== undefined && minTime > maxTime)
  )
    throw new RangeError(
      tx('请按从小到大的顺序填写非负时长', 'Enter nonnegative time limits in ascending order.'),
    )
  for (const { expected } of attention)
    if (typeof expected === 'string' ? !expected.trim() : !Number.isFinite(expected))
      throw new RangeError(
        tx('请填写注意力检测题的指定答案', 'Enter the expected answer for each attention check.'),
      )
  return n
}

/**
 * Screen responses in questionnaire order and retain all rows. Checks use the supplied scores without reverse coding.
 *
 * 按问卷题序筛查，保留全部记录。直接使用传入的分值，不反向计分。
 *
 * @param items - At least two equally long item columns, each with one or more rows. Use finite numbers and null or undefined for missing answers.
 *
 * 至少两列等长的题目数据，每列至少一行。分值须为有限数值，缺失用 null 或 undefined 表示。
 *
 * @param options - Flagging thresholds and optional attention and timing data in the same row order.
 *
 * 标记阈值及可选的注意力检测和时长数据，各列行序须一致。
 *
 * @returns Diagnostics in input order and the number of distinct flagged rows.
 *
 * 按输入顺序排列的逐行指标及至少命中一项的记录数。
 *
 * @throws If dimensions, values or thresholds are invalid.
 *
 * 维度、数值或阈值无效时抛出异常。
 */
export function screenResponses(
  items: readonly (readonly (number | null | undefined)[])[],
  options: ScreeningOptions = {},
) {
  const n = validate(items, options)
  const {
    minRun = items.length,
    maxSD,
    missingRate = 1,
    duplicates = true,
    duration,
    minTime = 0,
    maxTime = Infinity,
    attention = [],
  } = options
  const rows: ScreeningRow[] = []
  const first = new Map<string, number>()
  const answers: number[] = []
  for (let i = 0; i < n; ++i) {
    answers.length = 0
    let run = 0,
      longestRun = 0
    for (const item of items) {
      const answer = item[i]
      if (answer == null) {
        run = 0
        continue
      }
      if (!Number.isFinite(answer)) invalidValue()
      run = answer === answers.at(-1) ? run + 1 : 1
      longestRun = Math.max(longestRun, run)
      answers.push(answer)
    }
    const sd = answers.length >= 2 ? std(answers) : undefined
    const row: ScreeningRow = {
      longestRun,
      sd,
      missingRate: (items.length - answers.length) / items.length,
      failedChecks: [],
      flags: [],
    }
    if (longestRun >= minRun) row.flags.push('run')
    if (sd !== undefined && maxSD !== undefined && sd <= maxSD) row.flags.push('sd')
    if (row.missingRate >= missingRate) row.flags.push('missing')
    for (const [j, { responses, expected }] of attention.entries()) {
      const response = responses[i]
      if (response != null && typeof response !== 'string' && !Number.isFinite(response))
        invalidValue()
      if (response == null || String(response) !== String(expected)) row.failedChecks.push(j + 1)
    }
    if (row.failedChecks.length) row.flags.push('attention')
    if (duration) {
      const time = duration[i]
      if (time != null && !Number.isFinite(time)) invalidValue()
      if (time == null || time < minTime || time > maxTime) row.flags.push('duration')
    }
    if (duplicates && answers.length === items.length) {
      // Finite numbers have unambiguous comma-separated representations.
      const key = answers.join(',')
      const index = first.get(key)
      if (index === undefined) first.set(key, i)
      else {
        const head = rows[index]
        if (!head.duplicateGroup) {
          head.duplicateGroup = index + 1
          head.flags.push('duplicate')
        }
        row.duplicateGroup = index + 1
        row.flags.push('duplicate')
      }
    }
    rows.push(row)
  }
  const flagged = rows.reduce((count, row) => count + Number(row.flags.length > 0), 0)
  return { rows, flagged }
}

/**
 * Per-row diagnostics and the number of flagged rows.
 *
 * 逐行筛查指标与标记行数。
 */
export type ScreeningResult = ReturnType<typeof screenResponses>
