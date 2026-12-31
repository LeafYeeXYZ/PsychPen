import { tx } from '../../locale.ts'
import type { CfaInput } from './data.ts'
import { interval } from './expressions.ts'
import type { Design } from './model.ts'
import type { ModelFit } from './normal.ts'

/**
 * Free an item parameter in one group while retaining equality among the other groups.
 *
 * 在指定组释放题目参数，其他组仍保持相等。
 */
export interface CfaRelease {
  /**
   * Nonreference group label, as a string even for numeric groups.
   *
   * 非参照组标签，数字组别也须写成字符串。
   */
  group: string
  /**
   * Indicator column name.
   *
   * 题目列名。
   */
  item: string
  /**
   * Equality constraint to release. Residual refers to the item residual variance.
   *
   * 要释放的相等约束。残差指题目残差方差。
   */
  parameter: 'loading' | 'intercept' | 'threshold' | 'residual'
  /**
   * One-based index for a threshold release. Omit to free all thresholds of this item.
   *
   * 释放的阈值序号，从 1 开始。省略时释放该题的全部阈值。
   */
  threshold?: number
}

export function cfaReleases(
  release: readonly CfaRelease[] | undefined,
  groupLabels: string[],
  factors: { name: string; items: string[] }[],
  levels: number[],
  last: number,
): CfaInput['release'] {
  if (release === undefined) return
  if (!Array.isArray(release))
    throw new RangeError(tx('请用数组列出待释放的参数', 'List the releases in an array.'))
  if (!release.length) return
  const items = factors.flatMap((factor) => factor.items)
  const indexed = release.map((term) => ({
    ...term,
    group: groupLabels.indexOf(term?.group),
    item: items.indexOf(term?.item),
    threshold:
      term?.threshold === undefined
        ? undefined
        : Number.isInteger(term.threshold)
          ? term.threshold - 1
          : NaN,
  }))
  checkReleases(
    indexed,
    groupLabels.length,
    factors.map((f) => f.items.length),
    levels,
    last,
    { groupLabels, factors, items },
  )
  return indexed
}

export function checkReleases(
  release: NonNullable<CfaInput['release']>,
  groups: number,
  sizes: number[],
  levels: number[],
  last: number,
  labels?: { groupLabels: string[]; factors: { name: string }[]; items: string[] },
) {
  if (!Array.isArray(release))
    throw new RangeError(tx('请用数组列出待释放的参数', 'List the releases in an array.'))
  const count = sizes.reduce((a, b) => a + b, 0)
  const markers = new Set<number>()
  let offset = 0
  for (const size of sizes) {
    markers.add(offset)
    offset += size
  }
  const minimum = new Map([
    ['loading', 1],
    ['intercept', 2],
    ['threshold', 1],
    ['residual', 3],
  ])
  for (const [index, term] of release.entries()) {
    const { group, item } = term ?? {}
    if (
      !Number.isInteger(group) ||
      group <= 0 ||
      group >= groups ||
      !Number.isInteger(item) ||
      item < 0 ||
      item >= count
    )
      throw new RangeError(
        tx(
          '释放约束须指定有效题目和非参照组',
          'Specify an existing item and a nonreference group for each release.',
        ),
      )
    const { parameter, threshold } = term
    if (
      (minimum.get(parameter) ?? Infinity) > last ||
      Object.keys(term).some((key) => !['group', 'item', 'parameter', 'threshold'].includes(key))
    )
      throw new RangeError(
        tx(
          '释放的参数不属于所选等价层级',
          'Choose a parameter constrained at the requested invariance level.',
        ),
      )
    if (
      parameter === 'threshold'
        ? !levels.length ||
          (threshold !== undefined &&
            (!Number.isInteger(threshold) || threshold < 0 || threshold >= levels[item] - 1))
        : threshold !== undefined
    )
      throw new RangeError(
        tx(
          '仅有序题可释放阈值，阈值序号从 1 起且小于类别数',
          'Only ordinal items have thresholds. Use an index from 1 to one less than the category count.',
        ),
      )
    if (parameter === 'loading' && !levels.length && markers.has(item))
      throw new RangeError(
        tx(
          '首题载荷固定为 1，请先将其他锚题排在首位',
          'The first loading is fixed to 1. Put another anchor first.',
        ),
      )
    if (
      release.some(
        (t, j) =>
          j < index &&
          t.group === group &&
          t.item === item &&
          t.parameter === parameter &&
          (t.threshold === undefined || threshold === undefined || t.threshold === threshold),
      )
    )
      throw new RangeError(tx('同一参数不能重复释放', 'Do not release a parameter twice.'))
  }
  for (let g = 1; g < groups; g++) {
    const terms = release.filter((t) => t.group === g)
    let i = 0
    for (const [factor, size] of sizes.entries()) {
      let anchors = 0
      for (let j = 0; j < size; j++) {
        const released = terms.filter((t) => t.item === i)
        const common = levels.length ? sharedCuts(levels[i] - 1, released) : 0
        const loading = !released.some((t) => t.parameter === 'loading')
        const intercept = !released.some((t) => t.parameter === 'intercept')
        if (levels.length && ((!loading && common < 2) || (!intercept && common === 0)))
          throw new RangeError(
            tx(
              '{0} 释放载荷须保留两个相等阈值，释放截距须保留一个相等阈值',
              'For {0}, retain two equal thresholds to free a loading or one to free an intercept.',
              labels?.items[i] ?? String(i),
            ),
          )
        const anchored = !levels.length || common >= Math.min(levels[i] - 1, 2)
        if (loading && anchored && (last < 2 || intercept)) anchors++
        i++
      }
      if (anchors < 2)
        throw new RangeError(
          tx(
            '组 {0} 的因子 {1} 须保留至少两道锚题，强等价时还须共享截距和足够的阈值',
            'Keep at least two anchors for {1} in group {0}. Scalar invariance also requires shared intercepts and enough shared thresholds.',
            labels?.groupLabels[g] ?? String(g),
            labels?.factors[factor].name ?? String(factor),
          ),
        )
    }
  }
}

export function sharedCuts(cuts: number, terms: CfaInput['release']) {
  if (!terms) return cuts
  for (const term of terms)
    if (term.parameter === 'threshold') {
      if (term.threshold === undefined) return 0
      cuts--
    }
  return cuts
}

function testThresholds(levels: number[], nGroups: number, release: CfaInput['release']) {
  if (!release) return levels.some((n) => n > 3)
  for (let g = 1; g < nGroups; g++)
    if (
      levels.some(
        (n, i) =>
          sharedCuts(
            n - 1,
            release.filter((t) => t.group === g && t.item === i),
          ) > 2,
      )
    )
      return true
  return false
}

export function cfaSteps(
  levels: number[],
  nGroups: number,
  last: number,
  released: CfaInput['release'],
) {
  if (nGroups < 2 || last === 0) return []
  if (!levels.length) return Array.from({ length: last }, (_, i) => i + 1)
  const binary = levels.includes(2)
  if (binary && last === 1)
    throw new RangeError(
      tx(
        '含二分类题时需联合约束阈值、载荷和截距，请选强等价或严格等价',
        'With binary items, constrain thresholds, loadings and intercepts jointly. Choose scalar or strict invariance.',
      ),
    )
  // The first two shared thresholds only identify location and scale.
  return [
    ...(!binary && testThresholds(levels, nGroups, released) ? [1] : []),
    ...(!binary ? [2] : []),
    ...(last >= 2 ? [3] : []),
    ...(last >= 3 ? [4] : []),
  ]
}

function confidence(value: number, se: number) {
  const { z, p, lower, upper } = interval(value, se)
  return [value, se, z, p, lower, upper]
}

export function meanPairs(
  { proper, x, vcov }: Pick<ModelFit, 'proper' | 'x' | 'vcov'>,
  groups: Pick<Design, 'means' | 'parameters' | 'p'>[],
  scale: number[],
): number[][] {
  const result: number[][] = []
  if (!proper) return result
  const reference = groups[0]
  for (let g = 1; g < groups.length; g++)
    for (let h = 0; h < g; h++) {
      for (const [f, { id: a }] of groups[g].means.entries()) {
        const i = reference.p + f
        const variance = reference.parameters.find(
          (t) => t.kind === 'residual' && t.i === i && t.j === i,
        )
        if (!variance) continue
        const v = variance.id,
          b = groups[h].means[f]?.id ?? -1
        const sd = Math.sqrt(v < 0 ? variance.value : x[v])
        const diff = x[a] - (b < 0 ? 0 : x[b])
        const varDiff = vcov[a][a] + (b < 0 ? 0 : vcov[b][b] - 2 * vcov[a][b])
        // The reference variance can covary with both means via shared item parameters.
        const slope = -diff / (2 * sd * sd)
        const varStd =
          varDiff +
          (v < 0 ? 0 : slope * (slope * vcov[v][v] + 2 * (vcov[a][v] - (b < 0 ? 0 : vcov[b][v]))))
        if (!(sd > 0 && varDiff > 0 && varStd > 0) || !Number.isFinite(sd + varDiff + varStd))
          continue
        result.push([
          g + 1,
          h + 1,
          f + 1,
          ...confidence(diff * scale[i], Math.sqrt(varDiff) * scale[i]),
          sd * scale[i],
          ...confidence(diff / sd, Math.sqrt(varStd) / sd),
        ])
      }
    }
  return result
}

function contrast([estimate, se, z, p, low, high]: number[]) {
  return {
    /**
     * Estimated difference.
     *
     * 估计的均值差。
     */
    estimate,
    /**
     * Standard error of the contrast.
     *
     * 均值差的标准误。
     */
    se,
    /**
     * Wald z statistic.
     *
     * Wald z 统计量。
     */
    z,
    /**
     * Two-sided p-value for a zero difference.
     *
     * 检验均值差为零的双侧 p 值。
     */
    p,
    /**
     * Pointwise 95% confidence limits.
     *
     * 逐项 95% 置信区间上下限。
     */
    ci: [low, high] as [number, number],
  }
}

export function pairwiseMeans(
  pairs: number[][],
  groups: string[],
  factors: string[],
  partial: boolean,
) {
  return pairs.map(([g, h, f, ...values]) => ({
    /**
     * Group whose latent mean is compared.
     *
     * 待比较潜均值的组别。
     */
    group: groups[g - 1],
    /**
     * Group whose latent mean is subtracted.
     *
     * 减去该组的潜均值。
     */
    against: groups[h - 1],
    /**
     * Latent factor name.
     *
     * 潜因子名称。
     */
    factor: factors[f - 1],
    ...contrast(values),
    /**
     * Full or partial scalar model used for the mean contrast.
     *
     * 比较潜均值所用的完全或部分强等价模型。
     */
    level: partial ? ('partialScalar' as const) : ('scalar' as const),
    /**
     * Reference group with latent mean fixed to zero.
     *
     * 潜均值固定为零的参照组。
     */
    referenceGroup: groups[0],
    /**
     * Latent standard deviation in the reference group.
     *
     * 参照组潜变量标准差。
     */
    referenceSD: values[6],
    /**
     * Difference divided by the reference SD, with delta-method inference and pointwise 95% limits.
     *
     * 除以参照组标准差的均值差，采用 Delta 法推断并给出逐项 95% 置信限。
     */
    standardized: contrast(values.slice(7)),
  }))
}
