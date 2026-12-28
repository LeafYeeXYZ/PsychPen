import type { DataRow } from '../../types'
import { tx } from '../locale'
import { corr, mean, std, sum, vari } from '../statistics/base'
import { intraclass } from '../statistics/reliability/icc'
import { interval, probability, sampleSize, stat, table } from './analysisResult'
import { pairedCategories } from './associations'
import { numericColumns, uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'

type ItemOptions = { variables: string[]; reverse?: string[]; lower: number; upper: number }
export function itemReport(
  rows: DataRow[],
  { variables, reverse = [], lower, upper }: ItemOptions,
) {
  uniqueVariables(variables)
  if (variables.length < 2)
    throw new Error(tx('每个分量表至少选两题', 'Select at least two items per subscale.'))
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || !(upper > lower))
    throw new Error(tx('请指定有效的计分上下限', 'Enter valid lower and upper score bounds.'))
  if (reverse.some((v) => !variables.includes(v)))
    throw new Error(
      tx('反向题必须在所选题目中', 'Choose reverse-keyed items from the selected items.'),
    )
  const items = numericColumns(rows, variables).map((col, i) => {
    if (col.some((v) => v < lower || v > upper))
      throw new Error(
        tx(
          '存在超出计分范围的值，请核对缺失编码及上下限',
          'Some values fall outside the scoring range. Check missing codes and score bounds.',
        ),
      )
    return reverse.includes(variables[i]) ? col.map((v) => lower + (upper - v)) : col
  })
  const n = items[0].length,
    k = items.length
  if (n < 3)
    throw new Error(tx('至少需要三条完整记录', 'At least three complete cases are required.'))
  const total = items[0].map((_, i) => sum(items.map((col) => col[i])))
  const vt = vari(total)
  if (!(vt > 0))
    throw new Error(
      tx('总分没有变异，请检查计分方向', 'Total scores are constant. Check scoring directions.'),
    )
  const vs = items.map((v) => vari(v)),
    sv = sum(vs)
  const alpha = (k / (k - 1)) * (1 - sv / vt)
  const order = total.map((_, i) => i).toSorted((a, b) => total[a] - total[b])
  const m = Math.max(1, Math.round(n * 0.27))
  // 在高低组边界按同分人数分配权重，避免输入顺序改变区分度。
  function tailWeights(sorted: number[]) {
    const cutoff = total[sorted[m - 1]]
    const tied = sorted.filter((i) => total[i] === cutoff).length
    const weight = (m - sorted.findIndex((i) => total[i] === cutoff)) / tied
    return sorted
      .map((index, j) => ({ index, w: total[index] === cutoff ? weight : j < m ? 1 : 0 }))
      .filter((v) => v.w > 0)
  }
  const low = tailWeights(order),
    high = tailWeights(order.toReversed())
  const details = items.map((col, i) => {
    const rest = total.map((v, j) => v - col[j])
    const vr = vari(rest)
    const deleted = k > 2 && vr > 0 ? ((k - 1) / (k - 2)) * (1 - (sv - vs[i]) / vr) : NaN
    const top = sum(high.map(({ index, w }) => col[index] * w)) / m
    const bottom = sum(low.map(({ index, w }) => col[index] * w)) / m
    return [
      reportLabel(variables[i]),
      reverse.includes(variables[i]) ? tx('反向', 'Reverse') : tx('正向', 'Forward'),
      stat(mean(col)),
      stat(std(col)),
      stat((mean(col) - lower) / (upper - lower)),
      stat((top - bottom) / (upper - lower)),
      stat(vs[i] > 0 && vr > 0 ? corr(col, rest) : NaN),
      stat(deleted),
    ]
  })
  const frequencies = items.flatMap((col, i) => {
    const counts = new Map<number, number>()
    col.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1))
    if (counts.size > 50) return []
    return Array.from(counts)
      .toSorted(([a], [b]) => a - b)
      .map(([v, c]) => [reportLabel(variables[i]), v, c, stat(c / n)])
  })
  return [
    tx('## 量表项目分析', '## Scale item analysis'),
    sampleSize(n, rows.length) +
      tx(
        '每题范围 {0} 至 {1}。{2}',
        'Item range: {0} to {1}.{2}',
        lower,
        upper,
        reverse.length
          ? tx('反向计分 {0} 题。', ' Reverse-scored items: {0}.', reverse.length)
          : '',
      ),
    table(
      [
        tx('题数', 'Items'),
        tx('总分均值', 'Mean total score'),
        tx('总分 SD', 'Total score SD'),
        tx('题均分', 'Mean item score'),
        'Cronbach’s α',
      ],
      [[k, stat(mean(total)), stat(std(total)), stat(mean(total) / k), stat(alpha)]],
    ),
    tx(
      '难度 P 为平均得分在量程中的相对位置，0/1 题对应通过率。区分度 D 为总分最高和最低约 27% 的题均差除以量程，分界同分者按比例加权。CITC 为本题与其余题目合计的相关。',
      'Difficulty P locates the item mean within the scale range. For binary items, it is the pass rate. Discrimination D divides the difference in item means for the top and bottom 27% by the scale range, weighting boundary ties proportionally. CITC correlates each item with the sum of the others.',
    ),
    table(
      [
        tx('题目', 'Item'),
        tx('方向', 'Direction'),
        tx('均值', 'Mean'),
        'SD',
        'P',
        'D',
        'CITC',
        tx('删除后 α', 'α if deleted'),
      ],
      details,
    ),
    tx(
      '### 计分后得分分布（每题至多 50 个不同值）',
      '### Scored distributions (up to 50 distinct values per item)',
    ),
    frequencies.length
      ? table(
          [tx('题目', 'Item'), tx('得分', 'Score'), tx('人数', 'Count'), tx('比例', 'Proportion')],
          frequencies,
        )
      : tx(
          '不同得分过多，已省略分布。',
          'Distribution omitted due to the number of distinct scores.',
        ),
  ].join('\n\n')
}

export function kappaReport(
  rows: DataRow[],
  { variables, weight }: { variables: string[]; weight: 'none' | 'linear' | 'quadratic' },
) {
  const { counts, n, numeric, summary } = pairedCategories(rows, variables, 60)
  if (weight !== 'none' && !numeric)
    throw new Error(
      tx(
        '加权 Kappa 需要两列按等级顺序编码的数值',
        'Weighted kappa requires two numeric columns coded in ordinal order.',
      ),
    )
  const k = counts.length
  const a = counts.map((row) => sum(row) / n),
    b = counts.map((_, j) => sum(counts.map((r) => r[j])) / n)
  const dis = counts.map((row, i) =>
    row.map((_, j) =>
      weight === 'none'
        ? Number(i !== j)
        : (Math.abs(i - j) / (k - 1)) ** (weight === 'linear' ? 1 : 2),
    ),
  )
  const obs = sum(counts.map((row, i) => sum(row.map((x, j) => (x / n) * dis[i][j]))))
  const expectedA = dis.map((row) => sum(row.map((d, j) => d * b[j])))
  const expectedB = dis.map((_, j) => sum(dis.map((row, i) => row[j] * a[i])))
  const exp = sum(expectedA.map((d, i) => d * a[i]))
  if (!(exp > 0))
    throw new Error(
      tx(
        '两列没有可比较的类别变化',
        'No comparable variation in categories across the two columns.',
      ),
    )
  const value = 1 - obs / exp
  // 多项分布的 delta 法，两个边际均由同一张表估计。
  const influence = counts.flatMap((row, i) =>
    row.map((x, j) => ({
      p: x / n,
      d: -dis[i][j] / exp + (obs * (expectedA[i] + expectedB[j])) / exp ** 2,
    })),
  )
  const avg = sum(influence.map(({ p, d }) => p * d))
  const se = Math.sqrt(sum(influence.map(({ p, d }) => p * (d - avg) ** 2)) / n)
  const name = {
    none: tx('未加权', 'Unweighted'),
    linear: tx('线性加权', 'Linear weights'),
    quadratic: tx('二次加权', 'Quadratic weights'),
  }[weight]
  return [
    '## Cohen’s Kappa',
    tx(
      '{0}。{1}',
      '{0}. {1}',
      sampleSize(n, rows.length) + name,
      weight === 'none'
        ? ''
        : tx(
            '按观察到的数值等级升序计算等级距离。',
            'Distances use the ascending order of observed numeric levels.',
          ),
    ),
    summary,
    table(
      [
        tx('观察一致度', 'Observed agreement'),
        tx('随机期望一致度', 'Chance agreement'),
        'κ',
        'SE',
        tx('近似 95% CI', 'Approx. 95% CI'),
      ],
      [
        [
          stat(1 - obs),
          stat(1 - exp),
          stat(value),
          stat(se),
          se > 0 ? interval(Math.max(-1, value - 1.96 * se), Math.min(1, value + 1.96 * se)) : '—',
        ],
      ],
    ),
    tx('区间采用大样本 delta 法。', 'Intervals use the large-sample delta method.'),
  ].join('\n\n')
}

export function iccReport(
  rows: DataRow[],
  { variables }: { variables: string[] },
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  uniqueVariables(variables)
  if (variables.length < 2)
    throw new Error(tx('至少选择两列评分', 'Select at least two columns of ratings.'))
  const columns = numericColumns(rows, variables)
  const n = columns[0].length
  const results = intraclass(columns)
  const labels = [
    tx('单向随机 · 绝对一致', 'One-way random · Absolute agreement'),
    tx('双向随机 · 绝对一致', 'Two-way random · Absolute agreement'),
    tx('双向混合 · 一致性', 'Two-way mixed · Consistency'),
  ]
  if (!results.some((row) => Number.isFinite(row.icc)))
    throw new Error(
      tx(
        '无法估计 ICC，请检查评分和残差变异',
        'ICC estimation failed. Check variation in ratings and residuals.',
      ),
    )
  return [
    tx('## 组内相关系数 ICC', '## Intraclass correlation coefficients (ICC)'),
    sampleSize(n, rows.length) +
      tx(
        '评分列为 {0}。使用完整配对的方差分析。',
        'Rating columns: {0}. ANOVA uses complete sets of ratings.',
        variables.map(reportLabel).join(tx('、', ', ')),
      ),
    table(
      [
        tx('类型', 'Type'),
        tx('设计', 'Design'),
        tx('计分', 'Measure'),
        'ICC',
        '95% CI',
        'F',
        'df₁',
        'df₂',
        'p',
      ],
      results.map(({ icc, f, df1, df2, p, low, high }, i) => [
        `ICC(${1 + (i % 3)},${i < 3 ? '1' : 'k'})`,
        labels[i % 3],
        i < 3 ? tx('单人', 'Single') : tx('平均', 'Average'),
        stat(icc),
        interval(low, high),
        f === Infinity ? '∞' : stat(f),
        df1,
        df2,
        probability(p),
      ]),
    ),
  ].join('\n\n')
}
