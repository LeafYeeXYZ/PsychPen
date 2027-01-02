import { fitAncova, fitManova } from 'psychpen/anova'
import { mean } from 'psychpen/descriptive'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import {
  bounded,
  createTables,
  bounds as interval,
  probability,
  value as stat,
} from '../publication/table'
import { adjust } from './adjust'
import { adjustmentLabels } from './analysisOptions'
import { stat as displayStat, sampleSize } from './analysisResult'
import { partialEtaInterval, partialEtaNote } from './effectIntervals'
import { calculationBreaks, completeRows, encodeGroups, numericColumns } from './groups'
import { reportLabel } from './reportLabel'

interface AncovaOptions {
  value: string
  group: string
  controls: string[]
  correction: keyof typeof adjustmentLabels
}
export async function ancovaReport(
  rows: DataRow[],
  { value, group, controls, correction }: AncovaOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const pause = calculationBreaks(signal)
  if (!controls.length) throw new Error(tx('至少选择一个协变量', 'Select at least one covariate.'))
  const valid = completeRows(rows, [value, ...controls], [group])
  const { labels, codes } = encodeGroups(valid, group, 60)
  const [outcome, ...covariates] = numericColumns(valid, [value, ...controls])
  const fit = await fitAncova(codes, labels.length, covariates, outcome, pause)
  const p = fit.slope?.p ?? NaN
  const pairs = adjust(
    fit.pairs.map((v) => v.p),
    correction,
  )
  const simple = adjust(
    fit.simple.map((v) => v.p),
    correction,
  )
  signal.throwIfAborted()
  const { tables, table } = createTables()
  const report = [
    tx('## 协方差分析 ANCOVA', '## Analysis of covariance (ANCOVA)'),
    sampleSize(valid.length, rows.length) +
      tx(
        '因变量为 {0}，分组为 {1}。协变量固定在全样本均值 {2}。',
        'Outcome: {0}. Group: {1}. Covariates fixed at their sample means: {2}.',
        reportLabel(value),
        reportLabel(group),
        controls
          .map((v, i) => reportLabel(v) + ' = ' + displayStat(mean(covariates[i])))
          .join(tx('、', ', ')),
      ),
    table(
      tx('协方差分析', 'Analysis of covariance'),
      [tx('检验', 'Test'), 'df₁', 'df₂', 'F', 'p', tx('偏 η²', 'Partial η²'), '95% CI'],
      [fit.main, fit.slope].map((test, i) => [
        i
          ? tx('组别 × 协变量（联合）', 'Group × covariates (joint)')
          : tx('调整后组别效应', 'Adjusted group effect'),
        test?.df1 ?? '—',
        test?.df2 ?? '—',
        stat(test?.f ?? NaN),
        probability(test?.p ?? NaN),
        bounded(test?.eta),
        partialEtaInterval(test, valid.length),
      ]),
    ),
    partialEtaNote(),
    !Number.isFinite(p)
      ? tx(
          '> 无法估计交互模型，斜率齐性尚未验证。',
          '> The interaction model could not estimate differences in slopes.',
        )
      : p < 0.05
        ? tx(
            '> 组间斜率差异显著，共同斜率模型无法反映组间差异随协变量的变化。',
            '> Slopes differ significantly. The common-slope model cannot capture how group differences vary with covariates.',
          )
        : tx('组间斜率差异不显著。', 'Slope differences across groups are nonsignificant.'),
    tx('### 共同斜率模型', '### Common-slope model'),
    table(
      tx('调整后均值', 'Adjusted means'),
      [
        tx('组别', 'Group'),
        'n',
        tx('原始均值', 'Original mean'),
        tx('调整后均值', 'Adjusted mean'),
        'SE',
        '95% CI',
      ],
      fit.means.map(({ n, raw, value: estimate, se, low, high }, i) => [
        labels[i],
        n,
        stat(raw),
        stat(estimate),
        stat(se),
        interval(low, high, false),
      ]),
    ),
    tx(
      '差值为 A 减 B。各置信区间未作多重校正。各比较表内的全部双侧 p 值分别作 {0} 校正。',
      'Differences are A minus B. Intervals are pointwise. All two-sided p values in each comparison table share one {0} adjustment.',
      adjustmentLabels[correction],
    ),
    table(
      tx('组间比较', 'Group comparisons'),
      [
        tx('组 A', 'Group A'),
        tx('组 B', 'Group B'),
        tx('差值', 'Difference'),
        'SE',
        'df',
        '95% CI',
        'p',
        tx('校正 p', 'Adjusted p'),
      ],
      fit.pairs.map(({ i, j, difference, se, low, high, p: q }, index) => [
        labels[i],
        labels[j],
        stat(difference),
        stat(se),
        fit.main.df2,
        interval(low, high, false),
        probability(q),
        probability(pairs[index]),
      ]),
    ),
    ...(fit.simple.length
      ? [
          tx(
            '### 交互模型 · 共同取值范围的两端和中点',
            '### Interaction model · Endpoints and midpoint of the common range',
          ),
          table(
            tx('条件比较', 'Conditional comparisons'),
            [
              tx('协变量', 'Covariates'),
              tx('组 A', 'Group A'),
              tx('组 B', 'Group B'),
              tx('差值', 'Difference'),
              'SE',
              'df',
              '95% CI',
              'p',
              tx('校正 p', 'Adjusted p'),
            ],
            fit.simple.map(({ point, i, j, difference, se, low, high, p: q }, index) => [
              stat(point),
              labels[i],
              labels[j],
              stat(difference),
              stat(se),
              fit.slope?.df2 ?? '—',
              interval(low, high, false),
              probability(q),
              probability(simple[index]),
            ]),
          ),
        ]
      : controls.length === 1
        ? [
            tx(
              '无可用的组间重叠区间或交互模型不可估计，不报告条件比较。',
              'No conditional comparisons: the groups lack overlap or the interaction is not estimable.',
            ),
          ]
        : []),
  ].join('\n\n')
  return { report, tables }
}

export async function manovaReport(
  rows: DataRow[],
  { variables, group, controls = [] }: { variables: string[]; group: string; controls?: string[] },
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const pause = calculationBreaks(signal)
  if (variables.length < 2)
    throw new Error(tx('请至少选择两个因变量', 'Select at least two outcomes.'))
  const valid = completeRows(rows, [...variables, ...controls], [group])
  const { labels, codes } = encodeGroups(valid, group, 60)
  const counts = labels.map(() => 0)
  for (const code of codes) counts[code]++
  const cols = numericColumns(valid, [...controls, ...variables])
  const { mult, uni } = await fitManova(
    codes,
    labels.length,
    cols.slice(0, controls.length),
    cols.slice(controls.length),
    pause,
  )
  const adjusted = adjust(
    uni.map((v) => v.p),
    'holm',
  )
  signal.throwIfAborted()
  const { tables, table } = createTables()
  const testTitle = tx('组别联合检验', 'Joint group test')
  const followUpTitle = tx('单变量后续检验', 'Follow-up univariate tests')
  const report = [
    controls.length
      ? tx('## 多元协方差分析 MANCOVA', '## Multivariate analysis of covariance (MANCOVA)')
      : tx('## 多元方差分析 MANOVA', '## Multivariate analysis of variance (MANOVA)'),
    sampleSize(valid.length, rows.length) +
      tx(
        '因变量为 {2}，按 {0} 分组（{1}）。',
        'Outcomes: {2}. Groups: {0} ({1}). ',
        reportLabel(group),
        labels
          .map((label, i) => reportLabel(label) + ' <i>n</i> = ' + counts[i])
          .join(tx('、', ', ')),
        variables.map(reportLabel).join(tx('、', ', ')),
      ) +
      (controls.length
        ? tx(
            '先控制 {0}，假设各组回归斜率相同。',
            'Adjusted for {0}, assuming common slopes across groups.',
            controls.map(reportLabel).join(tx('、', ', ')),
          )
        : ''),
    table(
      testTitle,
      [testTitle, tx('统计量', 'Statistic'), tx('近似 F', 'Approx. F'), 'df₁', 'df₂', 'p'],
      mult.map(({ value: v, f, df1: d1, df2: d2, p }, i) => [
        ['Pillai', 'Wilks', 'Hotelling–Lawley', 'Roy'][i],
        i === 1 ? bounded(v) : stat(v),
        stat(f),
        Number.isInteger(d1) ? d1 : stat(d1),
        Number.isInteger(d2) ? d2 : stat(d2),
        probability(p),
      ]),
    ),
    ...(mult.some((test) => !Number.isFinite(test.df2))
      ? [
          tx(
            '> 残差自由度不足，无法计算部分统计量的近似 F 检验，相关结果用“—”标记。',
            '> A dash marks approximate F tests with insufficient residual degrees of freedom.',
          ),
        ]
      : []),
    ...(labels.length > 2
      ? [tx('Roy 的近似 F 为上界。', 'Roy’s approximate F is an upper bound.')]
      : []),
    '### ' + followUpTitle,
    tx(
      'Holm 校正涵盖所有因变量的单变量检验。',
      'Holm adjustment covers the univariate tests across all outcomes.',
    ),
    table(
      followUpTitle,
      [
        tx('因变量', 'Outcome'),
        'df₁',
        'df₂',
        'F',
        'p',
        tx('偏 η²', 'Partial η²'),
        '95% CI',
        'Holm p',
      ],
      uni.map(({ df1: d1, df2: d2, f, p, eta }, i) => [
        variables[i],
        d1,
        d2,
        stat(f),
        probability(p),
        bounded(eta),
        partialEtaInterval({ f, df1: d1, df2: d2 }, valid.length),
        probability(adjusted[i]),
      ]),
    ),
    partialEtaNote(),
  ].join('\n\n')
  return { report, tables }
}
