import { mean, median, std } from './core/base.ts'
import { spread } from './core/moments.ts'
import { tx } from './locale.ts'
import { invalidValue } from './validation.ts'

/**
 * Response category before reaction-time exclusions.
 *
 * 剔除反应时前的作答类别。
 */
export type TrialOutcome = 'correct' | 'error' | 'omission'

/**
 * First reason a trial was excluded from reaction-time summaries, in priority order.
 *
 * 每次试验未纳入反应时统计的首个原因，按优先级排列。
 */
export type TrialExclusion =
  | 'practice'
  | 'missingGroup'
  | 'error'
  | 'omission'
  | 'missingRT'
  | 'tooFast'
  | 'tooSlow'
  | 'outlier'

/**
 * Trial columns in the same row order. Use null or undefined for missing values.
 *
 * 行序一致的试次数据列。缺失值用 null 或 undefined 表示。
 */
export interface TrialData {
  /**
   * Participant identifiers. Text and numbers are distinct, and blank text counts as missing.
   *
   * 被试编号。区分文本和数值，空白文本视为缺失。
   */
  subject: readonly (string | number | null | undefined)[]
  /**
   * One column per factor or block, using the same matching rules as participant identifiers.
   * Omit to pool all conditions within each participant.
   *
   * 每个因素或区组各占一列，匹配规则同被试编号。省略时按被试汇总，不区分条件。
   */
  conditions?: readonly (readonly (string | number | null | undefined)[])[]
  /**
   * Reaction times in a common unit, such as milliseconds.
   *
   * 反应时，须使用同一单位（如毫秒）。
   */
  rt: readonly (number | null | undefined)[]
  /**
   * Mark practice trials true to exclude them from all summaries. Defaults to false throughout.
   *
   * 练习试次标记为 true，不参与任何汇总。默认均为正式试次。
   */
  practice?: readonly boolean[]
  /**
   * Score each trial independently of its time. Omit to summarize times for all responses without rates.
   *
   * 独立于反应时的逐次作答分类。省略时汇总所有作答的反应时，不计算三率。
   */
  outcome?: readonly TrialOutcome[]
}

/**
 * Cell statistic for a within-participant difference.
 *
 * 用于计算被试内条件差值的指标。
 */
export type TrialMetric =
  | 'mean'
  | 'median'
  | 'sd'
  | 'valid'
  | 'accuracy'
  | 'errorRate'
  | 'omissionRate'

/**
 * Compare two distinct observed combinations of factor levels in the order of the condition columns.
 *
 * 比较两种实际出现的不同水平组合，水平顺序与条件列顺序一致。
 */
export interface TrialContrast {
  /**
   * Levels for the minuend.
   *
   * 被减数对应的水平组合。
   */
  left: readonly (string | number)[]
  /**
   * Levels for the subtrahend.
   *
   * 减数对应的水平组合。
   */
  right: readonly (string | number)[]
  /**
   * Statistic to subtract. Rate differences require outcomes and use proportions.
   *
   * 作差指标。三率按比例作差，须提供作答分类。
   */
  metric: TrialMetric
}

/**
 * Reaction-time exclusions and optional condition differences.
 *
 * 反应时排除规则及可选的条件差值。
 */
export interface TrialOptions {
  /**
   * Inclusive nonnegative lower bound in the input time unit. Defaults to zero.
   *
   * 反应时下限，含边界，须非负，单位同输入数据。默认为零。
   */
  minRT?: number
  /**
   * Inclusive upper bound in the same unit, at least the lower bound. No upper bound by default.
   *
   * 同单位的反应时上限，含边界，不得小于下限。默认无上限。
   */
  maxRT?: number
  /**
   * After the absolute limits, trim once within each participant or each participant-by-condition cell.
   * Omit to disable SD trimming.
   *
   * 应用绝对阈值后，在各被试内或各被试的各条件组合内剔除一次异常值。省略时不按标准差剔除。
   */
  trim?: 'subject' | 'cell'
  /**
   * Exclude times more than this many sample SDs from the mean. Must be positive. Defaults to 3.
   *
   * 剔除偏离均值超过此倍数样本标准差的反应时。须为正数，默认为 3。
   */
  sd?: number
  /**
   * Differences to include in the wide output, in order. Defaults to none.
   *
   * 依次加入宽表的条件差值。默认不计算差值。
   */
  contrasts?: readonly TrialContrast[]
}

/**
 * Summaries of all nonpractice trials with the same participant and condition levels.
 *
 * 同一被试、同一条件组合下所有正式试次的汇总。
 */
export interface TrialCell {
  /**
   * Participant identifier.
   *
   * 被试编号。
   */
  subject: string | number
  /**
   * Factor and block levels in input column order.
   *
   * 按输入列顺序排列的因素与区组水平。
   */
  levels: (string | number)[]
  /**
   * Trial count before outcome or time exclusions, the denominator for all three rates.
   *
   * 按作答和反应时剔除前的试次数，为三率的共同分母。
   */
  total: number
  /**
   * Retained reaction-time count, possibly zero.
   *
   * 有效反应时次数，可能为零。
   */
  valid: number
  /**
   * Mean retained time or null if none remain.
   *
   * 有效反应时均值，无有效值时为 null。
   */
  mean: number | null
  /**
   * Median retained time or null if none remain.
   *
   * 有效反应时中位数，无有效值时为 null。
   */
  median: number | null
  /**
   * Sample SD of retained times or null for fewer than two.
   *
   * 有效反应时样本标准差，不足两次时为 null。
   */
  sd: number | null
  /**
   * Proportion correct or null without outcomes.
   *
   * 正确率，未提供作答分类时为 null。
   */
  accuracy: number | null
  /**
   * Proportion incorrect, excluding omissions from the numerator. Null without outcomes.
   *
   * 错误率，分子不含遗漏。未提供作答分类时为 null。
   */
  errorRate: number | null
  /**
   * Proportion omitted or null without outcomes.
   *
   * 遗漏率，未提供作答分类时为 null。
   */
  omissionRate: number | null
}

/**
 * Long and wide summaries with an audit trail in original trial order.
 *
 * 长表、宽表及按原始试次顺序记录的排除原因。
 */
export interface TrialResult {
  /**
   * One exclusion per input row, null for retained reaction times.
   *
   * 每个输入行的排除原因，有效反应时记为 null。
   */
  reasons: (TrialExclusion | null)[]
  /**
   * Observed combinations in first-appearance order, excluding practice and incomplete groups.
   *
   * 排除练习及分组信息不全的试次后，按首次出现顺序排列的水平组合。
   */
  levels: (string | number)[][]
  /**
   * One row per observed participant and combination, in first-appearance order.
   *
   * 每个实际出现的被试与水平组合占一行，按首次出现顺序排列。
   */
  long: TrialCell[]
  /**
   * One row per participant in first-appearance order.
   *
   * 每名被试占一行，按首次出现顺序排列。
   */
  wide: {
    /**
     * Participant identifier.
     *
     * 被试编号。
     */
    subject: string | number
    /**
     * Entries from the long table in the order of levels, null for unobserved combinations.
     *
     * 按水平组合顺序排列的长表记录，未观察到的组合记为 null。
     */
    cells: (TrialCell | null)[]
    /**
     * Left minus right for each requested contrast, null if either statistic is missing.
     *
     * 各项对比的左值减右值，任一指标缺失时为 null。
     */
    differences: (number | null)[]
  }[]
}

type Group = string | number

function present(value: Group | null | undefined): value is Group {
  if (value == null) return false
  if (typeof value === 'string') return Boolean(value.trim())
  if (!Number.isFinite(value))
    throw new TypeError(
      tx('分组值须为文本或有限数值', 'Group labels must be text or finite numbers.'),
    )
  return true
}

function validate(data: TrialData, options: TrialOptions) {
  const { subject, rt, practice, outcome, conditions = [] } = data
  const { minRT = 0, maxRT, trim, sd = 3 } = options
  if (
    !rt.length ||
    [subject, practice, outcome, ...conditions].some((col) => col && col.length !== rt.length)
  )
    throw new RangeError(
      tx('试次数据列须等长且非空', 'Trial columns must be nonempty and equally long.'),
    )
  if (
    !Number.isFinite(minRT) ||
    minRT < 0 ||
    (maxRT !== undefined && (!Number.isFinite(maxRT) || maxRT < minRT))
  )
    throw new RangeError(
      tx(
        '反应时上下限须非负，且上限不小于下限',
        'Reaction-time bounds must be nonnegative and in ascending order.',
      ),
    )
  if (
    (trim !== undefined && trim !== 'subject' && trim !== 'cell') ||
    !Number.isFinite(sd) ||
    sd <= 0
  )
    throw new RangeError(
      tx(
        '请选择剔除范围并填写正的标准差倍数',
        'Choose a trimming group and a positive SD multiplier.',
      ),
    )
  for (let i = 0; i < rt.length; i++) {
    if (rt[i] != null && !Number.isFinite(rt[i]))
      throw new TypeError(
        tx('非缺失反应时须为有限数值', 'Nonmissing reaction times must be finite numbers.'),
      )
    if (practice && typeof practice[i] !== 'boolean')
      throw new TypeError(tx('练习标记须为布尔值', 'Practice flags must be Boolean.'))
    if (outcome && !['correct', 'error', 'omission'].includes(outcome[i]))
      throw new TypeError(
        tx('作答须分为正确、错误或遗漏', 'Classify each response as correct, error or omission.'),
      )
  }
}

interface Bucket {
  subject: Group
  levels: Group[]
  total: number
  errors: number
  omissions: number
  rows: number[]
}

function indices(contrasts: readonly TrialContrast[], codes: Map<string, number>, scored: boolean) {
  return contrasts.map(({ left, right, metric }) => {
    const a = codes.get(JSON.stringify(left))
    const b = codes.get(JSON.stringify(right))
    if (a === undefined || b === undefined || a === b)
      throw new RangeError(
        tx(
          '请选择实际出现的两个不同条件组合',
          'Select two distinct observed combinations of conditions.',
        ),
      )
    if (
      !['mean', 'median', 'sd', 'valid', 'accuracy', 'errorRate', 'omissionRate'].includes(metric)
    )
      throw new RangeError(tx('请选择有效的差值指标', 'Select a valid contrast statistic.'))
    if (!scored && ['accuracy', 'errorRate', 'omissionRate'].includes(metric))
      throw new RangeError(
        tx('计算三率差值须提供作答分类', 'Rate differences require response outcomes.'),
      )
    return { a, b, metric }
  })
}

/**
 * Aggregate trials by participant and condition. Practice trials and rows missing any group label
 * contribute to neither times nor rates. Errors and omissions count toward rates only.
 * Reaction-time exclusions never change those rates. The input is left unchanged.
 *
 * 按被试和条件汇总试次。练习及分组信息不全的试次不参与统计。错误和遗漏仅计入三率，
 * 反应时剔除不影响三率。保留原始输入不变。
 *
 * @param data - Nonempty aligned trial columns with finite numeric values or explicit missing values.
 *
 * 各列按试次对齐，至少有一个试次。数值须有限，缺失值须明确标记。
 *
 * @param options - Inclusive time bounds, optional one-pass SD trimming and within-participant differences.
 *
 * 含边界的反应时范围、可选的单轮标准差剔除及被试内差值。
 *
 * @returns Trial-level exclusions and summaries in long and wide format.
 *
 * 逐次排除原因及长表和宽表汇总结果。
 *
 * @throws For invalid columns, thresholds or contrasts, or if the wide output would exceed
 * 1,000,000 cells including unobserved combinations and differences.
 *
 * 列、阈值或对比无效，或宽表超过 1,000,000 个单元格（含未观察到的组合与差值）时抛出异常。
 */
export function aggregateTrials(data: TrialData, options: TrialOptions = {}): TrialResult {
  validate(data, options)
  const { conditions = [], practice, outcome, rt } = data
  const { minRT = 0, maxRT = Infinity, trim, sd = 3, contrasts = [] } = options
  const levels: Group[][] = []
  const codes = new Map<string, number>()
  const subjects = new Map<Group, Map<number, number>>()
  const buckets: Bucket[] = []
  const reasons: TrialResult['reasons'] = Array.from({ length: rt.length }, (_, i) => {
    if (practice?.[i]) return 'practice'
    const id = data.subject[i]
    const labels = conditions.map((col) => col[i])
    if (!present(id) || !labels.every(present)) return 'missingGroup'

    const key = JSON.stringify(labels)
    let code = codes.get(key)
    if (code === undefined) {
      code = levels.length
      codes.set(key, code)
      levels.push(labels)
    }
    let cells = subjects.get(id)
    if (!cells) {
      cells = new Map()
      subjects.set(id, cells)
    }
    if (subjects.size * (levels.length + contrasts.length) > 1_000_000)
      throw new RangeError(
        tx(
          '宽表过大，请减少条件组合或对比',
          'The wide table is too large. Reduce the number of condition combinations or contrasts.',
        ),
      )
    let index = cells.get(code)
    if (index === undefined) {
      index = buckets.length
      cells.set(code, index)
      buckets.push({
        subject: id,
        levels: levels[code],
        total: 0,
        errors: 0,
        omissions: 0,
        rows: [],
      })
    }
    const bucket = buckets[index]
    bucket.total++
    if (outcome?.[i] === 'error') {
      bucket.errors++
      return 'error'
    }
    if (outcome?.[i] === 'omission') {
      bucket.omissions++
      return 'omission'
    }
    const time = rt[i]
    if (time == null) return 'missingRT'
    if (time < minRT) return 'tooFast'
    if (time > maxRT) return 'tooSlow'
    bucket.rows.push(i)
    return null
  })

  const pairs = indices(contrasts, codes, !!outcome)
  // Only rows with a finite time inside the absolute bounds reach the trimming pass.
  const timeAt = (i: number) => rt[i] ?? invalidValue()
  function exclude(rows: number[]) {
    if (rows.length < 2) return
    const { origin, offset, sd: scale } = spread(rows.map(timeAt))
    const cutoff = sd * scale
    for (const i of rows) if (Math.abs(timeAt(i) - origin - offset) > cutoff) reasons[i] = 'outlier'
  }
  if (trim === 'subject') {
    for (const cells of subjects.values())
      exclude(Array.from(cells.values()).flatMap((index) => buckets[index].rows))
  } else if (trim === 'cell') {
    for (const bucket of buckets) exclude(bucket.rows)
  }

  const long = buckets.map((bucket) => {
    const { total, errors, omissions, rows } = bucket
    const times = rows.filter((i) => !reasons[i]).map(timeAt)
    const valid = times.length
    return {
      subject: bucket.subject,
      levels: bucket.levels,
      total,
      valid,
      mean: valid ? mean(times) : null,
      median: valid ? median(times) : null,
      sd: valid > 1 ? std(times) : null,
      accuracy: outcome ? (total - errors - omissions) / total : null,
      errorRate: outcome ? errors / total : null,
      omissionRate: outcome ? omissions / total : null,
    }
  })
  const wide = Array.from(subjects, ([subject, groups]) => {
    const cells = Array<TrialCell | null>(levels.length).fill(null)
    for (const [k, index] of groups) cells[k] = long[index]
    const differences = pairs.map(({ a, b, metric }) => {
      const left = cells[a]?.[metric]
      const right = cells[b]?.[metric]
      return left == null || right == null ? null : left - right
    })
    return { subject, cells, differences }
  })
  return { reasons, levels, long, wide }
}
