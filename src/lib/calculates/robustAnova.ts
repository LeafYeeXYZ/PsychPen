import { pairedDifference, sphericity, welchAnova } from 'psychpen/anova'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import {
  bounded,
  createTables,
  bounds as interval,
  probability,
  value as stat,
} from '../publication/table'
import type { Cell } from '../publication/table'
import { inlineP, markBounded } from '../utils'
import { adjust } from './adjust'
import type { PeerAnovaOptions } from './analysisOptions'
import { peerAnovaFit } from './analysisReports'
import { stat as displayStat, sampleSize } from './analysisResult'
import { calculationBreaks, checkPairCount, splitGroups, uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'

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
      ? tx(
          'Mauchly <i>W</i> = {0}，{1}。',
          'Mauchly’s <i>W</i> = {0}, {1}.',
          markBounded(w),
          inlineP(p),
        )
      : tx(
          '样本量不足或协方差矩阵奇异，无法可靠检验球形性。',
          'Small sample size or singular covariance prevents a reliable sphericity test.',
        ),
    tx(
      '首表为未校正结果。若球形性不成立，参考 GG 或 HF 校正后的自由度和 <i>p</i> 值。',
      'The first table is unadjusted. If sphericity fails, use the GG- or HF-adjusted degrees of freedom and <i>p</i> values.',
    ),
    ...(!Number.isFinite(corrections[1].epsilon)
      ? [
          tx(
            '现有数据无法可靠估计 HF 校正系数。',
            'The data do not support a reliable HF estimate.',
          ),
        ]
      : []),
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
        bounded(epsilon),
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
      '差值为 A 减 B，按各对差值的标准差估计标准误，<i>df</i> = {0}。Holm 校正涵盖所有差值有变异的组对。',
      'Differences are A minus B. SEs use each pair’s difference SD, <i>df</i> = {0}. Holm adjustment covers all pairs with nonconstant differences.',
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
        interval(result.low, result.high, false),
      ])
      await pause()
    }
  }
  const count = data.reduce((total, values) => total + values.length, 0)
  const { tables, table } = createTables()
  const pairsTitle = tx('Games–Howell 两两比较', 'Games–Howell pairwise comparisons')
  const report = [
    tx('## Welch 单因素方差分析', '## Welch’s one-way ANOVA'),
    sampleSize(count, rows.length) +
      tx(
        '按“{0}”分组比较“{1}”的均值。',
        'Mean of “{1}” by “{0}”.',
        reportLabel(group),
        reportLabel(value),
      ),
    tx(
      '<i>F</i>({0}, {1}) = {2}，{3}。不假设各组方差相等。',
      '<i>F</i>({0}, {1}) = {2}, {3}. Group variances are estimated separately.',
      fit.df1,
      displayStat(fit.df2),
      displayStat(fit.f),
      inlineP(fit.p),
    ),
    table(
      tx('分组描述统计', 'Descriptive statistics by group'),
      [tx('组别', 'Group'), 'n', tx('均值', 'Mean'), tx('标准差', 'Standard deviation')],
      fit.groups.map(({ n, mean, sd }, i) => [groups[i], n, stat(mean), stat(sd)]),
    ),
    '### ' + pairsTitle,
    groups.length === 2
      ? tx(
          '差值按 A 减 B 计算。双侧 <i>p</i> 值和区间等同于 Welch <i>t</i> 检验，无需多重校正。',
          'The difference is A minus B. The two-sided <i>p</i> value and interval match Welch’s <i>t</i> test, with no adjustment needed.',
        )
      : tx(
          '差值按 A 减 B 计算。所有组对的 <i>p</i> 值和同时置信区间均按学生化极差分布近似校正。{0}',
          'Differences are A minus B. The studentized range gives approximate adjusted <i>p</i> values and simultaneous intervals across all pairs.{0}',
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
        groups.length === 2 ? 'p' : tx('校正 p', 'Adjusted p'),
        '95% CI',
      ],
      pairs,
    ),
  ].join('\n\n')
  return { report, tables }
}
