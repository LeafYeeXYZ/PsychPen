import { tx } from '../locale.ts'
import { vector } from '../validation.ts'
import { mean, quantile, sortedCopy, std } from './base.ts'
import { p2t, p2z } from './distribution/index.ts'

/**
 * Return the sample size, mean and sample standard deviation. For a single observation, `sd` is `undefined`.
 *
 * 返回样本量、均值和样本标准差。只有一个观测值时，`sd` 为 `undefined`。
 *
 * @param sample - A nonempty column of finite observations.
 *
 * 一列有限数值，至少有一个观测值。
 */
export function meanSummary(sample: number[]) {
  vector(sample)
  const n = sample.length
  const sd = n > 1 ? std(sample) : undefined
  return { n, mean: mean(sample), sd }
}

/**
 * Express the error bar as a multiple of the SD, one standard error or a 95% confidence interval.
 *
 * 用标准差的倍数、一个标准误或 95% 置信区间表示误差棒。
 */
export type ErrorSize = number | 'se' | 'ci'
/**
 * Return the half-width of an error bar around the mean.
 *
 * 返回均值误差棒的半宽。
 *
 * @param n - Number of observations, a nonnegative integer.
 *
 * 观测数，须为非负整数。
 *
 * @param sd - Nonnegative sample SD or `undefined` if unavailable.
 *
 * 样本标准差，须为非负数，无法计算时传入 `undefined`。
 *
 * @param kind - Nonnegative SD multiplier, `se` for one standard error, or `ci` for a two-sided 95% t interval.
 *
 * 非负数表示标准差的倍数，`se` 表示一个标准误，`ci` 表示双侧 95% t 置信区间。
 *
 * @returns `undefined` for a zero multiplier, fewer than two observations or missing SD.
 *
 * 倍数为 0、观测数不足 2 或未提供标准差时返回 `undefined`。
 */
export function meanError(n: number, sd: number | undefined, kind: ErrorSize) {
  if (
    !Number.isSafeInteger(n) ||
    n < 0 ||
    (sd != null && (!Number.isFinite(sd) || sd < 0)) ||
    (typeof kind === 'number' ? !Number.isFinite(kind) || kind < 0 : kind !== 'ci' && kind !== 'se')
  )
    throw new RangeError(
      tx('请检查样本量、标准差和误差棒类型。', 'Check the sample size, SD and error bar type.'),
    )
  if (kind === 0 || n < 2 || sd == null) return undefined
  if (typeof kind === 'number') return kind * sd
  return (sd / Math.sqrt(n)) * (kind === 'ci' ? p2t(0.05, n - 1) : 1)
}

/**
 * Return the lower whisker, Q1, median, Q3 and upper whisker in `box`.
 * Whiskers stop at the outermost observations within 1.5 IQR of the box. Values beyond them appear in `outliers`.
 *
 * `box` 依次给出下须端点、第一四分位数、中位数、第三四分位数和上须端点。
 * 从箱体两端向外各延伸 1.5 倍四分位距，范围内的最小值和最大值为须的端点，范围外的值列入 `outliers`。
 *
 * @param values - At least one finite observation for a single box.
 *
 * 一个箱体的观测值，至少一个，且均为有限数值。
 */
export function boxSummary(values: number[]) {
  if (!values.length || !values.every(Number.isFinite))
    throw new Error(
      tx('每个箱体至少需要一条有效的数值记录', 'Each box needs at least one valid numeric value.'),
    )
  const sample = sortedCopy(values)
  const q1 = quantile(sample, 0.25, true)
  const median = quantile(sample, 0.5, true)
  const q3 = quantile(sample, 0.75, true)
  const margin = (q3 - q1) * 1.5
  let left = 0
  let right = sample.length - 1
  while (sample[left] < q1 - margin) left++
  while (sample[right] > q3 + margin) right--
  return {
    box: [sample[left], q1, median, q3, sample[right]],
    outliers: [...sample.slice(0, left), ...sample.slice(right + 1)],
  }
}

/**
 * Return Q–Q plot coordinates and the quartile pairs defining the reference line. At least one axis needs a sample.
 *
 * 返回 Q–Q 图坐标及确定参考线的两对四分位数。至少一个轴须提供样本。
 *
 * @param a - Horizontal axis. Supply at least two finite observations or `null` for standard normal quantiles.
 *
 * 横轴。传入至少两个有限观测值，或用 `null` 选取标准正态分位数。
 *
 * @param b - Vertical axis. Use the same input rules as for `a`. Sample sizes may differ.
 *
 * 纵轴。取值要求与 `a` 相同，两组样本量可不同。
 *
 * @param count - Number of quantile pairs, an integer from 4 to 1,000.
 *
 * 分位点的配对数量，取 4 至 1,000 之间的整数。
 *
 * @param scale - Standardize each sample using its mean and sample SD. Requires positive SD.
 *
 * 设为 `true` 时，按各样本的均值和样本标准差分别做标准化。此时标准差须大于零。
 */
export function quantilePairs(
  a: number[] | null,
  b: number[] | null,
  count: number,
  scale: boolean,
) {
  if ((!a && !b) || !Number.isInteger(count) || count < 4 || count > 1000)
    throw new RangeError(
      tx('请选择样本和 4 至 1000 个分位点', 'Select a sample and 4 to 1,000 quantiles.'),
    )
  const prepare = (col: number[] | null) => {
    if (!col) return p2z
    vector(col, 2)
    const sorted = sortedCopy(col)
    const center = scale ? mean(col) : 0
    const spread = scale ? std(col, true, center) : 1
    if (!(spread > 0))
      throw new RangeError(
        tx(
          '标准化要求变量的标准差大于零',
          'Standardization requires a positive standard deviation.',
        ),
      )
    return (p: number) => (quantile(sorted, p, true) - center) / spread
  }
  const x = prepare(a),
    y = prepare(b)
  const points = Array.from({ length: count }, (_, i) => {
    const p = (i + 1) / (count + 1)
    return [x(p), y(p)] as [number, number]
  })
  const reference = [0.25, 0.75].map((p) => [x(p), y(p)] as [number, number])
  return { points, reference }
}

/**
 * Return counts and densities for equal-width, left-closed bins. Only the last includes its right endpoint.
 * Automatic binning uses the Freedman–Diaconis rule, or Sturges’ rule when the IQR is zero.
 *
 * 返回等宽分箱的频数和密度。各箱均包含左端点，仅最后一箱包含右端点。
 * 自动分箱采用 Freedman–Diaconis 规则，四分位距为零时改用 Sturges 规则。
 *
 * @param values - One or more finite observations. Constant values form one bin.
 *
 * 至少一个有限观测值。所有值相同时只分一箱。
 *
 * @param options - Set either `bins` or `width` for up to 200 bins. Omit both for automatic binning.
 *
 * 可指定箱数 `bins` 或组距 `width`，最多分 200 箱。两者均省略时自动分箱。
 */
export function histogram(
  values: number[],
  options: {
    /**
     * Number of bins, from 1 to 200. Omit when specifying a width.
     *
     * 箱数，取 1 至 200 的整数。指定组距时省略。
     */
    bins?: number
    /**
     * Positive bin width in the units of the sample.
     *
     * 正的组距，单位与样本相同。
     */
    width?: number
  } = {},
) {
  vector(values)
  const { bins, width } = options
  if (
    (width != null && bins != null) ||
    (bins != null && (!Number.isInteger(bins) || bins < 1 || bins > 200)) ||
    (width != null && (!(width > 0) || !Number.isFinite(width)))
  )
    throw new RangeError(
      tx('请指定正组距或 1 至 200 个分箱。', 'Choose a positive width or 1 to 200 bins.'),
    )
  const data = sortedCopy(values)
  const n = data.length
  const lower = data[0],
    span = data[n - 1] - lower
  const fd = (2 * (quantile(data, 0.75, true) - quantile(data, 0.25, true))) / Math.cbrt(n)
  const count =
    span === 0
      ? 1
      : width != null
        ? Math.max(1, Math.ceil(span / width - 1e-12))
        : (bins ?? Math.min(200, Math.max(1, Math.ceil(fd > 0 ? span / fd : Math.log2(n) + 1))))
  const step = width ?? (span === 0 ? Math.max(1, Math.abs(lower) * 0.01) : span / count)
  const start = span === 0 ? lower - step / 2 : lower
  if (count > 200 || !Number.isFinite(start + count * step) || !(start + step > start))
    throw new RangeError(
      tx(
        '分箱过多或组距过小，请增大组距。',
        'Too many bins or insufficient precision. Increase the bin width.',
      ),
    )
  const result = Array.from({ length: count }, (_, i) => ({
    lower: start + i * step,
    upper: i === count - 1 ? Math.max(start + count * step, data[n - 1]) : start + (i + 1) * step,
    count: 0,
    density: 0,
  }))
  let index = 0
  for (const value of data) {
    // A computed interior edge such as 3 * 0.1 may be one ulp above the observed 0.3.
    while (index < count - 1) {
      const edge = result[index].upper
      const tolerance = Math.min(
        step * 1e-10,
        Number.EPSILON * Math.max(Math.abs(edge), Math.abs(start), Math.abs(value)),
      )
      if (value < edge - tolerance) break
      index++
    }
    result[index].count++
  }
  for (const bin of result) {
    if (!(bin.upper > bin.lower))
      throw new RangeError(
        tx('组距过小，请调整数据单位。', 'Rescale the data or use a larger bin width.'),
      )
    bin.density = bin.count / n / step
    if (!Number.isFinite(bin.density))
      throw new RangeError(
        tx('密度超出数值范围，请调整单位。', 'Rescale the data to obtain finite densities.'),
      )
  }
  return result
}

/**
 * Return the bandwidth and coordinates of a Gaussian kernel density curve.
 *
 * 返回高斯核密度曲线的带宽和坐标。
 *
 * @param sample - At least two finite observations.
 *
 * 至少两个有限观测值。
 *
 * @param bandwidth - Positive kernel width. The default uses the sample SD and IQR. Required for constant samples.
 *
 * 正带宽，默认根据样本标准差和四分位距估计。所有值相同时须指定带宽。
 */
export function densityCurve(sample: number[], bandwidth?: number) {
  vector(sample, 2)
  const sorted = sortedCopy(sample)
  const sd = std(sorted)
  const spread = (quantile(sorted, 0.75, true) - quantile(sorted, 0.25, true)) / 1.34
  const h = bandwidth ?? 0.9 * Math.min(spread || sd, sd) * sample.length ** -0.2
  if (!(h > 0) || !Number.isFinite(h))
    throw new RangeError(
      tx(
        '密度估计需要有变异的数据或正带宽。',
        'Density estimation needs variation or a positive bandwidth.',
      ),
    )
  const low = sorted[0] - 3 * h,
    high = sorted[sorted.length - 1] + 3 * h
  if (!Number.isFinite(high - low) || !(high > low))
    throw new RangeError(tx('请调整带宽或数据尺度。', 'Adjust the bandwidth or rescale the data.'))
  const factor = 1 / (Math.sqrt(2 * Math.PI) * h * sample.length)
  // Add local grid points so distant outliers cannot make the grid skip narrow peaks.
  const grid = new Set(Array.from({ length: 161 }, (_, i) => low + (high - low) * (i / 160)))
  if ((high - low) / h > 80) {
    let last = -Infinity
    for (const v of sorted) {
      if (v - last < h / 2) continue
      last = v
      if (grid.size > 8192)
        throw new RangeError(
          tx(
            '数据跨度相对带宽过大，请调整数据尺度或带宽。',
            'The data span is too large for this bandwidth. Rescale the data or increase the bandwidth.',
          ),
        )
      for (let j = -24; j <= 24; j++) {
        const x = v + (j * h) / 4
        if (x >= low && x <= high) grid.add(x)
      }
    }
  }
  let first = 0
  const points = Array.from(grid)
    .toSorted((a, b) => a - b)
    .map((x) => {
      while (first < sorted.length && x - sorted[first] > 9 * h) first++
      let total = 0
      for (let j = first; j < sorted.length; j++) {
        const d = (x - sorted[j]) / h
        if (d < -9) break
        total += Math.exp(-0.5 * d * d)
      }
      return [x, total * factor] as [number, number]
    })
  return { bandwidth: h, points }
}

/**
 * Return the score, count, proportion and bar endpoints for each level of a diverging Likert chart.
 * With an odd number of levels, the middle category straddles zero symmetrically.
 *
 * 返回李克特量表发散条形图中各等级的分值、频数、比例和条形端点。
 * 等级数为奇数时，中间等级在零点两侧各占一半。
 *
 * @param values - One or more integer scores from `first` through `first + levels - 1`.
 *
 * 至少一个整数分值，范围从 `first` 到 `first + levels - 1`。
 *
 * @param first - Lowest score on the scale. Defaults to 1.
 *
 * 量表的最低分值，默认为 1。
 *
 * @param levels - Number of consecutive response levels, from 2 to 9. Defaults to 5.
 *
 * 连续的作答等级数，范围为 2 至 9，默认为 5。
 */
export function likertSummary(values: number[], first = 1, levels = 5) {
  vector(values)
  if (
    !Number.isSafeInteger(first) ||
    !Number.isInteger(levels) ||
    levels < 2 ||
    levels > 9 ||
    !Number.isSafeInteger(first + levels - 1)
  )
    throw new RangeError(
      tx(
        '请指定首个整数分值和 2 至 9 个等级。',
        'Choose an integer starting score and 2 to 9 levels.',
      ),
    )
  const counts = Array<number>(levels).fill(0)
  for (const v of values) {
    if (!Number.isInteger(v) || v < first || v >= first + levels)
      throw new RangeError(
        tx('题目包含超出指定等级的分值。', 'Some responses fall outside the specified levels.'),
      )
    counts[v - first]++
  }
  const middle = Math.floor(levels / 2)
  const left =
    counts.slice(0, middle).reduce((s, v) => s + v, 0) + (levels % 2 ? counts[middle] / 2 : 0)
  let start = -left
  return counts.map((count, i) => {
    const from = start / values.length
    start += count
    return {
      score: i + first,
      count,
      proportion: count / values.length,
      from,
      to: start / values.length,
    }
  })
}
