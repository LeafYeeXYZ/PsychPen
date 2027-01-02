import { pairedDifference, sphericity, welchAnova } from 'psychpen/anova'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { createTables, bounds as interval, probability, value as stat } from '../publication/table'
import type { Cell } from '../publication/table'
import { adjust } from './adjust'
import type { PeerAnovaOptions } from './analysisOptions'
import { peerAnovaFit } from './analysisReports'
import { stat as displayStat, probability as displayP, sampleSize } from './analysisResult'
import { calculationBreaks, checkPairCount, splitGroups, uniqueVariables } from './groups'

export async function repeatedAnalysis(
  rows: DataRow[],
  values: PeerAnovaOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const pause = calculationBreaks(signal)
  const { model, report: summary, tables: initial } = peerAnovaFit(rows, values)
  if (model.k === 2) return { report: summary, tables: initial }
  const labels = values.value
  const distances = labels.map(() => new Float64Array(model.k))
  const pairs: Cell[][] = []
  const ps: number[] = []
  for (let i = 0; i < model.k - 1; i++) {
    for (let j = i + 1; j < model.k; j++) {
      const pair = pairedDifference(model.values[i], model.values[j])
      distances[i][j] = distances[j][i] = pair.variance
      ps.push(pair.p)
      pairs.push([
        labels[i],
        labels[j],
        stat(pair.diff),
        stat(pair.se),
        stat(pair.t),
        probability(pair.p),
      ])
      await pause()
    }
  }
  signal.throwIfAborted()
  adjust(ps, 'holm', 'valid').forEach((p, i) => pairs[i].push(probability(p)))
  const { w, p, corrections } = sphericity(distances, model.n, model.f)
  const { tables, table } = createTables(initial)
  const corrected = [
    tx('## 球形性与校正', '## Sphericity and corrections'),
    Number.isFinite(p)
      ? tx('Mauchly W = {0}，p = {1}。', 'Mauchly’s W = {0}, p = {1}.', displayStat(w), displayP(p))
      : tx(
          '样本量不足或协方差矩阵奇异，无法可靠检验球形性。',
          'Small sample size or singular covariance prevents a reliable sphericity test.',
        ),
    tx(
      'GG 和 HF 校正调整自由度，保留原 F 值。',
      'GG and HF adjustments change the degrees of freedom and retain the original F.',
    ),
    table(
      tx('球形性校正', 'Sphericity corrections'),
      [
        tx('方法', 'Method'),
        'ε',
        tx('分子 df', 'Numerator df'),
        tx('分母 df', 'Denominator df'),
        'F',
        tx('校正 p', 'Adjusted p'),
      ],
      corrections.map(({ epsilon, df1, df2, p: adjusted }, i) => [
        i ? 'Huynh–Feldt (HF)' : 'Greenhouse–Geisser (GG)',
        stat(epsilon),
        stat(df1),
        stat(df2),
        stat(model.f),
        probability(adjusted),
      ]),
    ),
  ].join('\n\n')
  const pairedTitle = tx('配对比较 · Holm 校正', 'Paired comparisons · Holm adjustment')
  const report = [
    summary,
    corrected,
    '## ' + pairedTitle,
    tx(
      '按各对差值的标准差估计标准误，df = {0}。差值无变异时不检验。',
      'SEs use the SD of each pair’s differences, df = {0}. Constant differences are omitted from testing.',
      model.n - 1,
    ),
    table(
      pairedTitle,
      [
        tx('条件 A', 'Condition A'),
        tx('条件 B', 'Condition B'),
        tx('差值', 'Difference'),
        'SE',
        't',
        tx('双侧 p', 'Two-tailed p'),
        'Holm p',
      ],
      pairs,
    ),
  ].join('\n\n')
  return { report, tables }
}
export async function welchAnalysis(
  rows: DataRow[],
  { value, group }: { value: string; group: string },
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  uniqueVariables([value, group])
  const { groups, data } = splitGroups(rows, value, group)
  checkPairCount(groups.length)
  const pause = calculationBreaks(signal)
  const fit = welchAnova(data)
  const pairs: Cell[][] = []
  let omitted = false
  for (let i = 0; i < groups.length - 1; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const result = fit.compare(i, j)
      if (groups.length > 2 && result.df < 2) omitted = true
      pairs.push([
        groups[i],
        groups[j],
        stat(result.diff),
        stat(result.df),
        stat(result.q),
        probability(result.p),
        interval(result.low, result.high),
      ])
      await pause()
    }
  }
  const count = data.reduce((total, values) => total + values.length, 0)
  const { tables, table } = createTables()
  const pairsTitle = tx('Games–Howell 两两比较', 'Games–Howell pairwise comparisons')
  const report = [
    tx('## Welch 单因素方差分析', '## Welch’s one-way ANOVA'),
    sampleSize(count, rows.length),
    tx(
      'F({0}, {1}) = {2}，p = {3}。不假设各组方差相等。',
      'F({0}, {1}) = {2}, p = {3}. Group variances are estimated separately.',
      fit.df1,
      displayStat(fit.df2),
      displayStat(fit.f),
      displayP(fit.p),
    ),
    table(
      tx('分组描述统计', 'Descriptive statistics by group'),
      [tx('组别', 'Group'), 'n', tx('均值', 'Mean'), tx('标准差', 'Standard deviation')],
      fit.groups.map(({ n, mean, sd }, i) => [groups[i], n, stat(mean), stat(sd)]),
    ),
    '### ' + pairsTitle,
    tx(
      '差值按 A 减 B 计算。p 值和区间使用学生化极差分布校正。{0}',
      'Differences are A minus B. P values and intervals use the studentized range distribution.{0}',
      omitted
        ? tx(
            '有比较的自由度小于 2，超出学生化极差分布的计算范围，已省略该对的 p 值和区间。',
            ' For pairs with fewer than 2 degrees of freedom, p values and intervals are unavailable.',
          )
        : '',
    ),
    table(
      pairsTitle,
      [
        tx('组 A', 'Group A'),
        tx('组 B', 'Group B'),
        tx('差值', 'Difference'),
        'df',
        'q',
        tx('校正 p', 'Adjusted p'),
        '95% CI',
      ],
      pairs,
    ),
  ].join('\n\n')
  return { report, tables }
}
