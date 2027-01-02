/**
 * Group observations by K-means or hierarchical clustering and compare partitions.
 *
 * 用 K-means 或层次聚类对观测分组，比较聚类结果。
 *
 * @module clustering
 */

import { mean, sum } from './core/base.ts'
import { MIN_NORMAL, squareUnit, spread } from './core/moments.ts'
import { uniformSampler } from './core/random.ts'
import { tx } from './locale.ts'
import { choice, columns, seedValue } from './validation.ts'

/**
 * Settings for multivariate K-means.
 *
 * 多变量 K-means 聚类设置。
 */
export interface KMeansOptions {
  /**
   * Number of clusters, from 2 to 30, below the sample size and at most the number of distinct rows.
   *
   * 聚类数，取 2 至 30，须小于样本量且不超过互异行数。
   */
  clusters: number
  /**
   * Give each variable unit sample variance before clustering. Defaults to true.
   *
   * 聚类前将各变量的样本方差统一为 1，默认开启。
   */
  standardized?: boolean
  /**
   * Integer random seed from 0 to 2,147,483,647. Defaults to 2026.
   *
   * 0 至 2147483647 之间的整数随机种子，默认为 2026。
   */
  seed?: number
  /**
   * Number of K-means++ starts per partition, from 1 to 100. Defaults to 10.
   *
   * 每个聚类数的 K-means++ 初始解个数，取 1 至 100，默认为 10。
   */
  starts?: number
  /**
   * Compare partitions from one cluster through this count. Use at least `clusters` and
   * observe the same upper limits. With `'auto'`, stop at eight or the largest feasible count if smaller,
   * always including the requested count. Omit to fit only the requested partition.
   *
   * 从一类比较到指定类数。该值不得小于 `clusters`，上限与其相同。
   * 设为 `'auto'` 时比较到 8 类或更小的可行上限，并始终包含指定的类数。省略时仅拟合选定的类数。
   */
  compareTo?: number | 'auto'
}

/**
 * Settings for agglomerative hierarchical clustering.
 *
 * 凝聚式层次聚类设置。
 */
export interface HierarchicalOptions {
  /**
   * Number of clusters at the cut, from 2 to 30 and below the sample size.
   *
   * 切分得到的类别数，取 2 至 30，须小于样本量。
   */
  clusters: number
  /**
   * Give each variable unit sample variance before measuring distances. Defaults to true.
   *
   * 计算距离前将各变量的样本方差统一为 1，默认开启。
   */
  standardized?: boolean
  /**
   * Dissimilarity between observations. Defaults to Euclidean distance.
   *
   * 观测之间的距离，默认为欧氏距离。
   */
  metric?: 'euclidean' | 'manhattan'
  /**
   * Linkage rule. The default, Ward's minimum variance criterion (Ward.D2), requires Euclidean distance.
   *
   * 联结方法。默认用 Ward 最小方差法（Ward.D2），仅适用于欧氏距离。
   */
  linkage?: 'ward' | 'average' | 'single' | 'complete'
}

/**
 * Cluster summaries in order of first appearance.
 *
 * 按类别首次出现的顺序汇总聚类结果。
 */
export interface ClusterPartition {
  /**
   * Number of nonempty clusters.
   *
   * 非空类别数。
   */
  clusters: number
  /**
   * One-based cluster numbers in input row order.
   *
   * 各行的类别编号，从 1 开始。
   */
  membership: number[]
  /**
   * Number of observations per cluster.
   *
   * 各类的个案数。
   */
  counts: number[]
  /**
   * Means in original units, with one row per cluster and one column per variable.
   *
   * 原始量尺上的均值，每行一类，每列一个变量。
   */
  centers: number[][]
  /**
   * Mean silhouette over all observations. Singletons contribute zero.
   *
   * 所有个案的平均轮廓系数。单独成类的个案按零计算。
   */
  silhouette: number
  /**
   * Mean silhouette within each cluster.
   *
   * 各类内的平均轮廓系数。
   */
  silhouetteByCluster: number[]
}

/**
 * A candidate K-means partition on the analysis scale.
 *
 * 按分析量尺计算的候选 K-means 分组指标。
 */
export interface KMeansComparison {
  /**
   * Candidate cluster count.
   *
   * 候选类别数。
   */
  clusters: number
  /**
   * Sum of squared distances to the respective centers.
   *
   * 个案到所属类别中心的距离平方和。
   */
  totalWithinSS: number
  /**
   * Mean silhouette, or null for one cluster.
   *
   * 平均轮廓系数。仅一类时为 null。
   */
  silhouette: number | null
}

/**
 * Selected K-means solution and optional comparisons.
 *
 * 指定类别数的 K-means 解和可选的多方案比较。
 */
export interface KMeansResult extends ClusterPartition {
  /**
   * Within-cluster sums of squares on the analysis scale.
   *
   * 各类在分析量尺上的组内平方和。
   */
  withinSS: number[]
  /**
   * Sum of the within-cluster sums of squares.
   *
   * 组内平方和合计。
   */
  totalWithinSS: number
  /**
   * Lloyd iterations for the selected start.
   *
   * 选中起点的 Lloyd 迭代次数。
   */
  iterations: number
  /**
   * Candidates in ascending count order, empty when compareTo is omitted.
   *
   * 按类别数升序排列的候选方案。未指定 compareTo 时为空。
   */
  comparison: KMeansComparison[]
}

/**
 * A merge in a hierarchical tree. Negative child IDs denote one-based input rows
 * with the sign reversed. Positive IDs denote earlier one-based merge numbers.
 *
 * 层次聚类树的合并记录。负编号的绝对值为输入行号，正编号为先前合并的序号，均从 1 开始。
 */
export interface ClusterMerge {
  /**
   * Left child ID.
   *
   * 左分支编号。
   */
  left: number
  /**
   * Right child ID.
   *
   * 右分支编号。
   */
  right: number
  /**
   * Linkage height, using the Ward.D2 convention for Ward.
   *
   * 合并高度。Ward 法采用 Ward.D2 的定义。
   */
  height: number
}

/**
 * The complete tree and its cut at the requested cluster count.
 *
 * 整棵聚类树及按指定类别数切分的结果。
 */
export interface HierarchicalResult extends ClusterPartition {
  /**
   * Merges in nondecreasing height order.
   *
   * 按高度非递减排列的合并记录。
   */
  merges: ClusterMerge[]
  /**
   * Zero-based row indices in leaf order.
   *
   * 从左到右各叶节点对应的行索引，从 0 开始。
   */
  order: number[]
}

function checkCount(k: number, n: number) {
  const max = Math.min(n - 1, 30)
  if (!Number.isInteger(k) || k < 2 || k > max)
    throw new RangeError(
      tx('聚类数须为 2 至 {0} 的整数', 'Choose an integer from 2 to {0} clusters', max),
    )
}

function rescale(): never {
  throw new RangeError(
    tx(
      '距离超出数值范围，请调整变量单位',
      'Rescale variables to keep distances within numeric range',
    ),
  )
}

function observations(data: number[][], standardized: boolean, manhattan = false) {
  const scales = new Float64Array(data.length)
  let totalSS = 0
  const rows = Array.from({ length: data[0].length }, () => new Float64Array(data.length))
  for (const [j, column] of data.entries()) {
    if (column.every((v) => v === column[0]))
      throw new RangeError(tx('第 {0} 列没有变异', 'Column {0} is constant', j + 1))
    // Power-of-two scaling keeps large offsets and very small sample SDs representable.
    const unit = standardized ? squareUnit([column]) : 1
    const x = unit === 1 ? column : column.map((v) => v / unit)
    const { variance, sd } = spread(x)
    if (!(variance >= MIN_NORMAL && Number.isFinite(variance))) rescale()
    totalSS += (standardized ? 1 : variance) * (x.length - 1)
    scales[j] = standardized ? 1 / sd : 1
    for (let i = 0; i < x.length; i++) rows[i][j] = x[i]
  }

  // Scale differences instead of coordinates. Centering on a distant overall
  // mean first can erase all variation within a tight cluster.
  function squared(a: Float64Array, b: Float64Array, offset?: Float64Array) {
    let s = 0
    for (let j = 0; j < a.length; j++) s += ((a[j] - b[j] - (offset?.[j] ?? 0)) * scales[j]) ** 2
    return s
  }
  function distance(a: Float64Array, b: Float64Array) {
    if (!manhattan) return Math.sqrt(squared(a, b))
    let s = 0
    for (let j = 0; j < a.length; j++) s += Math.abs(a[j] - b[j]) * scales[j]
    return s
  }
  return { rows, totalSS, squared, distance }
}

type Sample = ReturnType<typeof observations>

// Number groups by their first observation, independently of start order or tree orientation.
function partition(labels: Int32Array, k: number) {
  const order: number[] = []
  const codes = new Int32Array(k)
  const counts = Array<number>(k).fill(0)
  const membership = Array.from(labels, (label) => {
    if (!codes[label]) codes[label] = order.push(label)
    counts[codes[label] - 1]++
    return codes[label]
  })
  return { clusters: k, counts, membership, order }
}

type Partition = ReturnType<typeof partition>

function groupMeans(data: number[][], fit: Partition) {
  const groups = fit.counts.map(() => Array<number>())
  fit.membership.forEach((label, i) => groups[label - 1].push(i))
  return groups.map((group) => data.map((column) => mean(group.map((i) => column[i]))))
}

// Reuse one distance row across candidate partitions. No n-by-n matrix is needed for K-means.
function silhouettes({ rows, distance }: Sample, fits: Partition[]) {
  const n = rows.length
  const distances = new Float64Array(n)
  const totals = fits.map((fit) => fit.counts.map(() => 0))
  const sums = new Float64Array(30)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) distances[j] = distance(rows[i], rows[j])
    for (let f = 0; f < fits.length; f++) {
      const { counts, membership } = fits[f]
      const own = membership[i] - 1
      if (counts[own] === 1) continue
      sums.fill(0, 0, counts.length)
      for (let j = 0; j < n; j++) sums[membership[j] - 1] += distances[j]
      const a = sums[own] / (counts[own] - 1)
      let b = Infinity
      for (let c = 0; c < counts.length; c++) if (c !== own) b = Math.min(b, sums[c] / counts[c])
      if (a !== b) totals[f][own] += (b - a) / Math.max(a, b)
    }
  }
  return totals.map((values, i) => ({
    silhouette: sum(values) / n,
    silhouetteByCluster: values.map((v, c) => v / fits[i].counts[c]),
  }))
}

function initialize({ rows, squared }: Sample, k: number, random: () => number) {
  const nearest = new Float64Array(rows.length).fill(Infinity)
  const centers = [rows[Math.floor(random() * rows.length)]]
  for (let c = 1; c < k; c++) {
    let total = 0
    for (let i = 0; i < rows.length; i++) {
      nearest[i] = Math.min(nearest[i], squared(rows[i], centers[c - 1]))
      total += nearest[i]
    }
    if (!Number.isFinite(total)) rescale()
    if (!total)
      throw new RangeError(
        tx('聚类数超过了互异个案数（{0}）', 'Only {0} distinct observations are available', c),
      )
    let remaining = random() * total
    let selected = 0
    for (let i = 0; i < rows.length; i++) {
      if (!nearest[i]) continue
      selected = i
      remaining -= nearest[i]
      if (remaining <= 0) break
    }
    centers.push(rows[selected])
  }
  return centers
}

function lloyd(sample: Sample, k: number, random: () => number) {
  const { rows, squared } = sample
  // Store centers as offsets from a member of the current cluster.
  const anchors = initialize(sample, k, random)
  const offsets = anchors.map((row) => new Float64Array(row.length))
  const labels = new Int32Array(rows.length).fill(-1)
  const counts = new Int32Array(k)
  const next = anchors.slice()
  const sums = anchors.map((row) => new Float64Array(row.length))
  for (let iteration = 1; iteration <= 300; iteration++) {
    let changed = false
    counts.fill(0)
    for (const x of sums) x.fill(0)
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      let best = Infinity
      let winner = 0
      for (let c = 0; c < k; c++) {
        const d = squared(row, anchors[c], offsets[c])
        if (d < best) {
          best = d
          winner = c
        }
      }
      if (winner !== labels[i]) changed = true
      labels[i] = winner
      if (!counts[winner]++) next[winner] = row
      for (let j = 0; j < row.length; j++) sums[winner][j] += row[j] - next[winner][j]
    }
    if (!changed) {
      const residuals = new Float64Array(k)
      for (let i = 0; i < rows.length; i++)
        residuals[labels[i]] += squared(rows[i], anchors[labels[i]], offsets[labels[i]])
      const totalWithinSS = sum(residuals)
      if (!Number.isFinite(totalWithinSS)) rescale()
      const fit = partition(labels, k)
      const withinSS = fit.order.map((c) => residuals[c])
      return { ...fit, withinSS, totalWithinSS, iterations: iteration }
    }
    // Reject degenerate starts rather than reporting empty clusters.
    if (counts.includes(0)) return
    for (let c = 0; c < k; c++) {
      anchors[c] = next[c]
      for (let j = 0; j < anchors[c].length; j++) offsets[c][j] = sums[c][j] / counts[c]
    }
  }
}

function bestFit(sample: Sample, k: number, starts: number, seed: number) {
  // Restart the stream for each k so adding an elbow plot never changes the chosen partition.
  const random = uniformSampler(seed)
  let best: ReturnType<typeof lloyd>
  for (let i = 0; i < starts; i++) {
    const fit = lloyd(sample, k, random)
    if (fit && (!best || fit.totalWithinSS < best.totalWithinSS)) best = fit
    if (best?.totalWithinSS === 0) break
  }
  if (!best)
    throw new RangeError(
      tx(
        '未得到 {0} 个非空类的收敛解，请增加起点数或减少聚类数',
        'No converged solution with {0} nonempty clusters. Try more starts or fewer clusters.',
        k,
      ),
    )
  return best
}

/**
 * Fit K-means with squared Euclidean distances. Keep the converged Lloyd solution
 * with the smallest within-cluster sum of squares across K-means++ starts.
 *
 * 用欧氏距离平方拟合 K-means。由 K-means++ 生成初始解，保留 Lloyd 迭代收敛后组内平方和最小的解。
 *
 * @param data - Two or more nonconstant numeric columns, with at least three complete rows in matching order.
 *
 * 两列或以上有变异的数值变量，至少三行完整观测，各列行序须一致。
 * @param options - Cluster count, scaling, random starts and optional comparison range.
 *
 * 聚类数、标准化设置、随机起点及可选的比较范围。
 * @returns Membership in input order, numbered from one by first appearance, cluster counts and
 * original-scale centers by cluster. Within-cluster sums of squares and mean silhouettes overall and by cluster use
 * the analysis scale. Singletons have silhouette zero. Comparisons omit the silhouette for one
 * cluster (`null`) and are empty unless `compareTo` is set.
 *
 * 按输入行序给出类别编号（按首次出现从 1 编号）、各类人数及原量尺上的各类中心。
 * 组内平方和、整体与各类的平均轮廓系数按分析量尺计算，单个案类的轮廓系数为 0。
 * 仅一类时轮廓系数为 `null`，未设置 `compareTo` 时比较结果为空。
 * @throws If the input or settings are invalid or no start converges to the requested number of nonempty clusters.
 *
 * 输入或设置无效，或所有起点均未收敛到指定数量的非空类时抛出异常。
 */
export function kMeans(data: number[][], options: KMeansOptions): KMeansResult {
  const { clusters, standardized = true, seed = 2026, starts = 10, compareTo } = options
  const n = columns(data, 2, 3)
  checkCount(clusters, n)
  seedValue(seed)
  if (!Number.isInteger(starts) || starts < 1 || starts > 100)
    throw new RangeError(tx('起点数须为 1 至 100 的整数', 'Choose 1 to 100 random starts'))
  if (compareTo !== undefined && compareTo !== 'auto') {
    checkCount(compareTo, n)
    if (compareTo < clusters)
      throw new RangeError(
        tx(
          '比较上限不能小于选定的聚类数',
          'The comparison range must include the selected cluster count',
        ),
      )
  }
  const sample = observations(data, standardized)
  let limit = compareTo
  if (limit === 'auto') {
    const distinct = new Set<string>()
    for (const row of sample.rows) {
      distinct.add(row.join(','))
      if (distinct.size >= 8) break
    }
    limit = Math.max(clusters, Math.min(n - 1, distinct.size))
  }
  const fits =
    limit === undefined
      ? [bestFit(sample, clusters, starts, seed)]
      : Array.from({ length: limit - 1 }, (_, i) => bestFit(sample, i + 2, starts, seed))
  const scores = silhouettes(sample, fits)
  const index = compareTo === undefined ? 0 : clusters - 2
  const selected = fits[index]
  const comparison: KMeansComparison[] = []
  if (compareTo !== undefined) {
    const totalWithinSS = sample.totalSS
    if (!Number.isFinite(totalWithinSS)) rescale()
    comparison.push({ clusters: 1, totalWithinSS, silhouette: null })
    fits.forEach((fit, i) =>
      comparison.push({
        clusters: fit.clusters,
        totalWithinSS: fit.totalWithinSS,
        silhouette: scores[i].silhouette,
      }),
    )
  }
  return {
    clusters,
    membership: selected.membership,
    counts: selected.counts,
    centers: groupMeans(data, selected),
    withinSS: selected.withinSS,
    totalWithinSS: selected.totalWithinSS,
    iterations: selected.iterations,
    ...scores[index],
    comparison,
  }
}

// One triangle suffices because only the surviving cluster's row and column change at a merge.
function pairIndex(a: number, b: number) {
  return a < b ? (b * (b - 1)) / 2 + a : (a * (a - 1)) / 2 + b
}

function hierarchy({ rows, squared, distance }: Sample, linkage: HierarchicalOptions['linkage']) {
  const n = rows.length
  const distances = new Float64Array((n * (n - 1)) / 2)
  const ward = linkage === 'ward'
  for (let i = 1; i < n; i++) {
    for (let j = 0; j < i; j++) {
      const d = ward ? squared(rows[i], rows[j]) : distance(rows[i], rows[j])
      if (!Number.isFinite(d)) rescale()
      distances[pairIndex(i, j)] = d
    }
  }

  // These four linkages are reducible. Chaining nearest neighbors until a mutual
  // pair is found avoids a full matrix scan at each merge. Prefer the previous
  // node on ties to prevent cycles, then stably sort disjoint merges by height.
  const counts = new Int32Array(n).fill(1)
  const nodes = Int32Array.from(counts, (_, i) => -i - 1)
  const chain: number[] = []
  const steps: (ClusterMerge & { id: number })[] = []
  while (steps.length < n - 1) {
    if (!chain.length) chain.push(counts.findIndex((size) => size > 0))
    const a = chain[chain.length - 1]
    const previous = chain[chain.length - 2] ?? -1
    let b = previous
    let d = b < 0 ? Infinity : distances[pairIndex(a, b)]
    for (let j = 0; j < n; j++) {
      if (!counts[j] || j === a) continue
      const candidate = distances[pairIndex(a, j)]
      if (candidate < d) {
        d = candidate
        b = j
      }
    }
    if (b !== previous) {
      chain.push(b)
      continue
    }
    chain.length -= 2
    const x = counts[a],
      y = counts[b]
    for (let j = 0; j < n; j++) {
      const z = counts[j]
      if (!z || j === a || j === b) continue
      const u = distances[pairIndex(a, j)],
        v = distances[pairIndex(b, j)]
      const value = ward
        ? ((x + z) * u + (y + z) * v - z * d) / (x + y + z)
        : linkage === 'average'
          ? (x * u + y * v) / (x + y)
          : linkage === 'single'
            ? Math.min(u, v)
            : Math.max(u, v)
      if (!Number.isFinite(value)) rescale()
      // Roundoff at tied heights must never move a parent before its children.
      distances[pairIndex(a, j)] = Math.max(d, value)
    }
    const id = steps.length + 1
    steps.push({ left: nodes[a], right: nodes[b], height: ward ? Math.sqrt(d) : d, id })
    nodes[a] = id
    counts[a] = x + y
    counts[b] = 0
  }
  const ids = new Int32Array(n)
  return steps
    .toSorted((a, b) => a.height - b.height)
    .map((step, i) => {
      ids[step.id] = i + 1
      const left = step.left < 0 ? step.left : ids[step.left]
      const right = step.right < 0 ? step.right : ids[step.right]
      const swap = left < 0 && right < 0 ? left < right : left > right
      return { left: swap ? right : left, right: swap ? left : right, height: step.height }
    })
}

function cut(merges: ClusterMerge[], clusters: number) {
  const n = merges.length + 1
  const labels = new Int32Array(n)
  // Avoid recursion even for a single-link chain spanning the full sample.
  const stack = [{ id: n - 1, group: -1 }]
  const order: number[] = []
  let next = 0
  while (stack.length) {
    const { id, group } = stack[stack.length - 1]
    stack.pop()
    const label = group < 0 && id <= n - clusters ? next++ : group
    if (id < 0) {
      labels[-id - 1] = label
      order.push(-id - 1)
    } else {
      const { left, right } = merges[id - 1]
      stack.push({ id: right, group: label }, { id: left, group: label })
    }
  }
  return { fit: partition(labels, clusters), order }
}

/**
 * Build a complete agglomerative tree and cut it at a specified cluster count.
 *
 * 构造完整的凝聚式聚类树，并按指定聚类数切分。
 *
 * @param data - Two or more nonconstant numeric columns in matching order, with 3 to 5,000
 * complete rows. The upper bound limits storage for pairwise distances.
 *
 * 两列或以上有变异的数值变量，各列行序须一致。完整观测为 3 至 5000 行，以限制距离矩阵占用的内存。
 * @param options - Cluster count, scaling, distance and linkage.
 *
 * 聚类数、标准化设置、距离与联结方法。
 * @returns Membership in input order, numbered from one by first appearance, cluster counts,
 * original-scale means and mean silhouettes overall and by cluster. Singletons have silhouette zero.
 * Each merge references leaves by negative one-based row numbers and subtrees by positive one-based
 * merge numbers. `order` lists zero-based row indices from left to right.
 *
 * 按输入行序给出类别编号（按首次出现从 1 编号）、各类人数、原量尺上的各类均值及整体与各类的平均轮廓系数。
 * 单个案类的轮廓系数为 0。合并记录中，负数的绝对值是从 1 开始的观测行号，正数是从 1 开始的合并序号。
 * `order` 给出从左至右的观测行索引，从 0 开始。
 * @throws If the data or settings are invalid, including Manhattan distance with Ward linkage.
 *
 * 数据或设置无效时抛出异常，包括 Ward 法与曼哈顿距离的组合。
 */
export function hierarchicalClustering(
  data: number[][],
  options: HierarchicalOptions,
): HierarchicalResult {
  const { clusters, standardized = true, metric = 'euclidean', linkage = 'ward' } = options
  const n = columns(data, 2, 3)
  if (n > 5000)
    throw new RangeError(
      tx(
        '层次聚类最多支持 5000 个完整个案，请先筛选数据',
        'Hierarchical clustering supports up to 5,000 complete cases. Filter the data first.',
      ),
    )
  checkCount(clusters, n)
  choice(metric, ['euclidean', 'manhattan'])
  choice(linkage, ['ward', 'single', 'average', 'complete'])
  if (linkage === 'ward' && metric !== 'euclidean')
    throw new RangeError(tx('Ward 法只能使用欧氏距离', 'Ward linkage requires Euclidean distance'))
  const sample = observations(data, standardized, metric === 'manhattan')
  const merges = hierarchy(sample, linkage)
  const { fit, order } = cut(merges, clusters)
  return {
    clusters,
    membership: fit.membership,
    counts: fit.counts,
    centers: groupMeans(data, fit),
    ...silhouettes(sample, [fit])[0],
    merges,
    order,
  }
}
