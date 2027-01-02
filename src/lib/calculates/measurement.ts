import { intraclass, kappa, itemAnalysis } from 'psychpen/reliability'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { sampleSize } from './analysisResult'
import { pairedCategories } from './associations'
import { numericColumns, uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'

type ItemOptions = { variables: string[]; reverse?: string[]; lower: number; upper: number }
export function itemReport(
  rows: DataRow[],
  { variables, reverse = [], lower, upper }: ItemOptions,
) {
  uniqueVariables(variables)
  const result = itemAnalysis(numericColumns(rows, variables), {
    lower,
    upper,
    reverse: reverse.map((name) => variables.indexOf(name)),
  })
  const { n, k, alpha, scores: items, totalMean, totalSD, itemMean } = result
  const details = result.details.map((item, i) => [
    variables[i],
    item.reversed ? tx('反向', 'Reverse') : tx('正向', 'Forward'),
    pub.value(item.mean),
    pub.value(item.sd),
    pub.bounded(item.difficulty),
    pub.bounded(item.discrimination),
    pub.bounded(item.citc),
    pub.bounded(item.alphaIfDeleted),
  ])
  const frequencies = items.flatMap((col, i) => {
    const counts = new Map<number, number>()
    col.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1))
    if (counts.size > 50) return []
    return Array.from(counts)
      .toSorted(([a], [b]) => a - b)
      .map(([v, c]) => [variables[i], v, c, pub.bounded(c / n)])
  })
  const { table, tables } = pub.createTables()
  const report = [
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
      tx('量表项目分析', 'Scale item analysis'),
      [
        tx('题数', 'Items'),
        tx('总分均值', 'Mean total score'),
        tx('总分 SD', 'Total score SD'),
        tx('题均分', 'Mean item score'),
        'Cronbach’s α',
      ],
      [[k, pub.value(totalMean), pub.value(totalSD), pub.value(itemMean), pub.bounded(alpha)]],
    ),
    tx(
      '难度 <i>P</i> 为题均分在量程中的相对位置，0/1 题对应通过率。区分度 <i>D</i> 为高分组减低分组的题均差除以量程。按总分取两端各约 27%（每组折合 {0} 人），分界同分者按比例加权。CITC 为本题与其余题目总分的相关。',
      'Difficulty <i>P</i> locates the item mean within its range and equals the pass rate for 0/1 items. Discrimination <i>D</i> is the difference in item means (upper − lower) divided by the score range. The tails each include about 27% of cases by total score (weighted <i>n</i> = {0}), with proportional weights for ties. CITC correlates each item with the sum of the others.',
      result.tailSize,
    ),
    table(
      tx('题目', 'Item'),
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
    result.details.some((item) => !Number.isFinite(item.citc))
      ? tx(
          '本题或其余题目总分无变异时，CITC 无定义。',
          'CITC is undefined if the item or the remaining total is constant.',
        )
      : '',
    result.details.some((item) => !Number.isFinite(item.alphaIfDeleted))
      ? tx(
          '删题后不足两题或剩余总分无变异时，无法估计 α。',
          'After deletion, α requires at least two remaining items and variation in their total.',
        )
      : '',
    tx(
      '### 计分后得分分布（每题至多 50 个不同值）',
      '### Scored distributions (up to 50 distinct values per item)',
    ),
    frequencies.length
      ? table(
          tx('计分后得分分布', 'Scored distributions'),
          [tx('题目', 'Item'), tx('得分', 'Score'), tx('人数', 'Count'), tx('比例', 'Proportion')],
          frequencies,
        )
      : tx(
          '不同得分过多，已省略分布。',
          'Distribution omitted due to the number of distinct scores.',
        ),
  ]
    .filter(Boolean)
    .join('\n\n')
  return { report, tables }
}

export function kappaReport(
  rows: DataRow[],
  { variables, weight }: { variables: string[]; weight: 'none' | 'linear' | 'quadratic' },
) {
  const { counts, n, numeric, contingency } = pairedCategories(rows, variables, 60)
  if (weight !== 'none' && !numeric)
    throw new Error(
      tx(
        '加权 Kappa 需要两列按等级顺序编码的数值',
        'Weighted kappa requires two numeric columns coded in ordinal order.',
      ),
    )
  const { observed, expected, kappa: value, se, ci } = kappa(counts, weight)
  const name = {
    none: tx('未加权', 'Unweighted'),
    linear: tx('线性加权', 'Linear weights'),
    quadratic: tx('二次加权', 'Quadratic weights'),
  }[weight]
  const { table, tables } = pub.createTables([contingency])
  const report = [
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
    pub.tableMarkdown(contingency),
    table(
      'Cohen’s Kappa',
      [
        tx('观察一致度', 'Observed agreement'),
        tx('随机期望一致度', 'Chance agreement'),
        'κ',
        'SE',
        tx('近似 95% CI', 'Approx. 95% CI'),
      ],
      [
        [
          pub.bounded(observed),
          pub.bounded(expected),
          pub.bounded(value),
          pub.value(se),
          ci ? pub.boundedCI(...ci) : '—',
        ],
      ],
    ),
    ci
      ? tx('区间采用大样本 delta 法。', 'The interval uses the large-sample delta method.')
      : tx(
          '标准误为零，无法估计 κ 的 delta 法区间。',
          'The delta-method interval for κ is unavailable because the standard error is zero.',
        ),
  ].join('\n\n')
  return { report, tables }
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
  const { table, tables } = pub.createTables()
  const report = [
    tx('## 组内相关系数 ICC', '## Intraclass correlation coefficients (ICC)'),
    sampleSize(n, rows.length) +
      tx(
        '每个对象有 {1} 次评分（{0}）。平均评分为这 {1} 次评分的均值。各项区间单独估计，<i>F</i> 检验针对 ICC = 0。',
        'Each subject has {1} ratings ({0}). Average measures use the mean of these {1} ratings. Intervals are pointwise. The <i>F</i> tests assess ICC = 0.',
        variables.map(reportLabel).join(tx('、', ', ')),
        variables.length,
      ),
    table(
      tx('组内相关系数 ICC', 'Intraclass correlation coefficients (ICC)'),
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
        i < 3 ? tx('单次', 'Single') : tx('平均', 'Average'),
        pub.bounded(icc),
        pub.boundedCI(low, high),
        f === Infinity ? '∞' : pub.value(f),
        df1,
        df2,
        pub.probability(p),
      ]),
    ),
    results.some(({ icc, low, high }) => ![icc, low, high].every(Number.isFinite))
      ? tx(
          '横线表示该设计下的方差分量无法给出有限的 ICC 或区间。',
          'Dashes indicate that the variance components do not yield a finite ICC or interval for that design.',
        )
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
  return { report, tables }
}
