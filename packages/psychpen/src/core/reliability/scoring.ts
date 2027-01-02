import { tx } from '../../locale.ts'
import { choice } from '../../validation.ts'
import { mean, sum } from '../base.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import { matchesMissingCode } from '../missingCode.ts'

/**
 * Scoring settings for a scale or one of its dimensions.
 *
 * 量表或分维度的计分设置。
 */
export interface ScaleDimension {
  /**
   * Unique score name across scales and dimensions.
   *
   * 得分名称，所有量表及维度间不得重名。
   */
  name: string
  /**
   * Distinct item names. Dimensions may share items from their parent scale.
   *
   * 不重复的题目名称。不同维度可共用所属量表中的题目。
   */
  items: string[]
  /**
   * Required number of valid responses, from one through the item count.
   *
   * 最低有效题数，介于 1 与所选题目数之间。
   */
  minimum: number
  /**
   * Sum or mean of valid keyed responses. Sums are not prorated.
   *
   * 对有效的同向题得分求和或取均值。求和时不按题目总数折算。
   */
  aggregate: 'sum' | 'mean'
}

/**
 * Response bounds, item keys and missing codes shared by a scale and its dimensions.
 *
 * 量表与分维度共用的量程、题目方向和缺失编码。
 */
export interface ScaleScoringRule extends ScaleDimension {
  /**
   * Smallest valid response.
   *
   * 允许的最低题分。
   */
  lower: number
  /**
   * Largest valid response, strictly above the lower bound.
   *
   * 允许的最高题分，须大于最低分。
   */
  upper: number
  /**
   * Items scored as lower + upper − response. Defaults to none.
   *
   * 按下界 + 上界 − 原分计分的题目。默认无反向题。
   */
  reverse?: string[]
  /**
   * Additional missing codes checked before reversal. Numeric codes also match their string equivalents.
   *
   * 反向计分前排除的额外缺失编码。数值编码也匹配对应的字符串。
   */
  missing?: (string | number)[]
  /**
   * Item-specific missing codes and ranges applied alongside the shared codes.
   *
   * 与共用缺失编码同时生效的逐题缺失设置。
   */
  itemMissing?: {
    /**
     * Name of the item.
     *
     * 题目名称。
     */
    name: string
    /**
     * Additional codes for this item only.
     *
     * 仅适用于本题的额外缺失编码。
     */
    missingValues?: unknown[]
    /**
     * Inclusive interval of numeric values to treat as missing.
     *
     * 视为缺失的数值区间，包含两端。
     */
    missingRange?: [number, number]
  }[]
  /**
   * Optional dimensions, each scored independently of the full scale.
   *
   * 可选分维度。各维度的计分不受总分是否有效的影响。
   */
  dimensions?: ScaleDimension[]
}

/**
 * Scoring and item checks for one record.
 *
 * 单条记录的得分及题目核查结果。
 */
export interface ScalePartScore {
  /**
   * Score name from the rule.
   *
   * 规则指定的得分名称。
   */
  name: string
  /**
   * Sum or mean, or undefined for too few valid items or any invalid response.
   *
   * 总分或均分。有效题不足或存在无效作答时为 undefined。
   */
  score: number | undefined
  /**
   * Number of valid items before applying the minimum count.
   *
   * 判断是否达到最低题数前的有效题数。
   */
  count: number
  /**
   * Keyed values in item order, with undefined for missing or invalid responses.
   *
   * 按题目顺序排列的同向得分。缺失或无效作答为 undefined。
   */
  values: (number | undefined)[]
  /**
   * Items with missing responses.
   *
   * 作答缺失的题目。
   */
  gaps: string[]
  /**
   * Items with nonnumeric, nonfinite or out-of-range responses.
   *
   * 作答为非数值、非有限值或超出量程的题目。
   */
  invalid: string[]
  /**
   * True for at least three items with identical, complete, valid responses before reversal.
   *
   * 至少三题、作答完整有效且反向计分前各题同分时为真。
   */
  straight: boolean
}

/**
 * Full scale and dimension results for one record.
 *
 * 单条记录的量表与分维度得分。
 */
export interface ScaleScore extends ScalePartScore {
  /**
   * Dimension results in the requested order, empty for an undivided scale.
   *
   * 按指定顺序排列的各维度结果。未设维度时为空数组。
   */
  dimensions: ScalePartScore[]
}

function prepareScale(rule: ScaleScoringRule, names: Set<string>) {
  const { lower, upper, reverse = [], missing = [], itemMissing = [] } = rule
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower >= upper)
    throw new RangeError(tx('请核对量程上下界', 'Check the scale bounds.'))
  const items = new Set(rule.items)
  uniqueVariables(reverse)
  if (reverse.some((name) => !items.has(name)))
    throw new Error(
      tx('反向题必须在所选题目中', 'Select reverse-keyed items from the chosen items.'),
    )
  const reversed = new Set(reverse)
  const codes = new Map(itemMissing.map((item) => [item.name, item]))
  if (
    codes.size !== itemMissing.length ||
    itemMissing.some(
      ({ name, missingRange: range }) =>
        !items.has(name) ||
        (range && (range.length !== 2 || !range.every(Number.isFinite) || range[0] > range[1])),
    )
  )
    throw new Error(tx('请核对逐题缺失设置', 'Check the item-specific missing codes.'))

  function preparePart({ name, items: selected, minimum, aggregate }: ScaleDimension) {
    if (!name.trim() || name.trim() !== name || names.has(name))
      throw new Error(
        tx(
          '量表与维度须分别命名，名称不能重复或含首尾空格',
          'Use distinct score names without leading or trailing spaces.',
        ),
      )
    names.add(name)
    uniqueVariables(selected)
    if (!selected.length || selected.some((key) => !items.has(key)))
      throw new Error(tx('请为「{0}」选择量表中的题目', 'Select scale items for “{0}”.', name))
    if (!Number.isInteger(minimum) || minimum < 1 || minimum > selected.length)
      throw new RangeError(
        tx(
          '最低有效题数须在 1 与题目数之间',
          'Set the minimum valid count between 1 and the number of items.',
        ),
      )
    choice(aggregate, ['sum', 'mean'])
    const keys = selected.map((key) => ({
      key,
      back: reversed.has(key),
      extra: codes.get(key)?.missingValues,
      range: codes.get(key)?.missingRange,
    }))
    return (row: Observation): ScalePartScore => {
      const gaps: string[] = [],
        invalid: string[] = [],
        valid: number[] = []
      let first: number | undefined,
        same = true
      const values = keys.map(({ key, back, extra, range }) => {
        const raw = Object.hasOwn(row, key) ? row[key] : undefined
        if (
          raw == null ||
          missing.some((v) => matchesMissingCode(raw, v)) ||
          extra?.some((v) => matchesMissingCode(raw, v)) ||
          (range && typeof raw === 'number' && raw >= range[0] && raw <= range[1])
        ) {
          gaps.push(key)
          return undefined
        }
        if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < lower || raw > upper) {
          invalid.push(key)
          return undefined
        }
        first ??= raw
        if (raw !== first) same = false
        const value = back ? sum([lower, upper, -raw]) : raw
        valid.push(value)
        return value
      })
      const count = valid.length
      const score =
        count >= minimum && !invalid.length
          ? aggregate === 'mean'
            ? mean(valid)
            : sum(valid)
          : undefined
      if (score !== undefined && !Number.isFinite(score))
        throw new RangeError(tx('计分值超出数值范围', 'Score outside the numeric range.'))
      return {
        name,
        score,
        count,
        values,
        gaps,
        invalid,
        straight: same && count >= 3 && count === keys.length,
      }
    }
  }
  const overall = preparePart(rule)
  const dimensions = rule.dimensions?.map(preparePart) ?? []
  return (row: Observation) => ({
    ...overall(row),
    dimensions: dimensions.map((score) => score(row)),
  })
}

/**
 * Prepare a row scorer for one or more scales. Missing values are excluded before reversal.
 * An invalid response withholds only scores that use that item.
 *
 * 为一个或多个量表生成逐行计分函数。反向计分前先排除缺失值。
 * 无效作答只影响使用该题的得分。
 *
 * @param rules - At least one scoring rule. Score names must be unique across the batch.
 *
 * 至少一条计分规则。整批得分名称须互不重复。
 * @returns A function returning scores in rule order for one record.
 *
 * 返回的函数按规则顺序给出单条记录的得分。
 * @throws If a rule is invalid or a score exceeds the numeric range.
 *
 * 规则无效或得分超出数值范围时抛出异常。
 */
export function scaleScorer(rules: ScaleScoringRule[]): (
  /**
   * Responses by item name. Absent keys, null and undefined count as missing.
   *
   * 按题目名称记录的作答。缺少对应键、null 和 undefined 均视为缺失。
   */
  row: Observation,
) => ScaleScore[] {
  if (!rules.length) throw new RangeError(tx('请至少添加一个量表', 'Add at least one scale.'))
  const names = new Set<string>()
  const scorers = rules.map((rule) => prepareScale(rule, names))
  return (row) => scorers.map((score) => score(row))
}
