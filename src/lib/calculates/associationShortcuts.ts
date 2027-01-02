import { kendallW, phiCorrelation, pointBiserial } from 'psychpen/correlation'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { inlineP, markBounded, markS } from '../utils'
import { sampleSize, stat } from './analysisResult'
import { completeRows, encodeGroups } from './groups'
import { reportLabel } from './reportLabel'

export function pointBiserialReport(
  rows: DataRow[],
  { value, group, alpha = 0.05 }: { value: string; group: string; alpha?: number },
) {
  const valid = completeRows(rows, [value], [group])
  const { codes, labels } = encodeGroups(valid, group, 2)
  const result = pointBiserial(
    valid.map((r) => Number(r[value])),
    codes,
    alpha,
  )
  const { r, t, p, df, ci, means, counts } = result
  const level = Number((100 * (1 - alpha)).toPrecision(12))
  const direction =
    r === 0
      ? tx(
          '两组的“{0}”均值相同。',
          'The two groups have equal means for “{0}”.',
          reportLabel(value),
        )
      : tx(
          '“{0}”组的“{1}”均值更高。',
          'The mean of “{1}” is higher in group “{0}”.',
          reportLabel(labels[r > 0 ? 1 : 0]),
          reportLabel(value),
        )
  const { table, tables } = pub.createTables()
  const report = [
    tx('## 点二列相关', '## Point-biserial correlation'),
    tx('<i>r</i> = {0}。{1}', '<i>r</i> = {0}. {1}', markBounded(r), direction),
    table(
      tx('各组均值', 'Group means'),
      [group, tx('编码', 'Code'), 'n', tx('均值', 'Mean')],
      labels.map((label, i) => [label, i, counts[i], pub.value(means[i])]),
    ),
    tx(
      '<i>t</i>({0}) = {1}，双侧 {2}。',
      '<i>t</i>({0}) = {1}, two-sided {2}. ',
      df,
      markS(t),
      inlineP(p, alpha),
    ) +
      (Math.abs(r) === 1
        ? tx(
            '完全相关时无法估计 Fisher 置信区间。',
            'A Fisher CI cannot be estimated for a perfect correlation.',
          )
        : ci
          ? tx(
              '{0}% Fisher 置信区间为 {1}。',
              '{0}% Fisher CI {1}.',
              level,
              pub.display(pub.boundedCI(...ci), true),
            )
          : tx(
              '至少需要四对完整观测才能估计置信区间。',
              'A confidence interval requires four or more complete pairs.',
            )),
    sampleSize(valid.length, rows.length).trimEnd(),
  ].join('\n\n')
  return { report, tables }
}

const coding = (label: string, i: number) => i + ' = ' + label

export function phiReport(rows: DataRow[], { row, column }: { row: string; column: string }) {
  const valid = completeRows(rows, [], [row, column])
  const a = encodeGroups(valid, row, 2)
  const b = encodeGroups(valid, column, 2)
  const { phi, observed, chiSquare, p, fisherP, expected } = phiCorrelation(a.codes, b.codes)
  const direction =
    phi === 0
      ? tx(
          '两个变量编码相同的观测数与独立假设下的期望数相等。',
          'The observed and expected counts of matching codes are equal.',
        )
      : phi > 0
        ? tx(
            '两个变量编码相同的观测数多于独立假设下的期望数。',
            'Matching codes occur more often than expected under independence.',
          )
        : tx(
            '两个变量编码相同的观测数少于独立假设下的期望数。',
            'Matching codes occur less often than expected under independence.',
          )
  const { table, tables } = pub.createTables()
  const report = [
    tx('## φ 相关', '## Phi correlation'),
    tx('φ = {0}。{1}', 'φ = {0}. {1}', markBounded(phi), direction),
    table(
      tx('列联表', 'Contingency table'),
      [row + ' × ' + column, ...b.labels.map(coding)],
      a.labels.map((label, i) => [coding(label, i), ...observed[i]]),
    ),
    tx(
      'Pearson χ²(1) = {0}，{1}。Fisher 双侧精确检验 {2}。',
      'Pearson χ²(1) = {0}, {1}. Fisher’s two-sided exact test {2}.',
      stat(chiSquare),
      inlineP(p),
      inlineP(fisherP),
    ),
    expected.some((line) => line.some((v) => v < 5))
      ? tx(
          '有期望频数小于 5 的单元格，优先查看 Fisher 精确检验。',
          'Some expected counts are below 5. Prefer Fisher’s exact test.',
        )
      : '',
    sampleSize(valid.length, rows.length).trimEnd(),
  ]
    .filter(Boolean)
    .join('\n\n')
  return { report, tables }
}

export function kendallWReport(rows: DataRow[], { variables }: { variables: string[] }) {
  if (variables.length < 2)
    throw new Error(tx('请至少选择两名评分者', 'Select at least two raters.'))
  const valid = completeRows(rows, variables)
  const result = kendallW(variables.map((name) => valid.map((r) => Number(r[name]))))
  const { w, statistic, df, p, raters, targets, constantRaters } = result
  return [
    tx('## Kendall 和谐系数 W', '## Kendall’s coefficient of concordance W'),
    tx(
      '{0} 名评分者对 {1} 个对象的排序一致性为 <i>W</i> = {2}。W 越接近 1，排序越一致。',
      'For {0} raters and {1} targets, <i>W</i> = {2}. Values closer to 1 indicate greater agreement in rank order.',
      raters,
      targets,
      markBounded(w),
    ),
    tx(
      '按评分者分别编秩，并列值取平均秩。经并列校正，近似 χ²({0}) = {1}，{2}。',
      'Ranks are assigned within each rater using midranks for ties. The tie-corrected approximation gives χ²({0}) = {1}, {2}.',
      df,
      stat(statistic),
      inlineP(p),
    ),
    tx('评分者为 {0}。', 'Raters included {0}.', variables.map(reportLabel).join(tx('、', ', '))),
    constantRaters
      ? tx(
          '其中 {0} 名评分者给所有对象相同的评分，未区分对象的次序。',
          'Of these raters, {0} assigned the same score to every target and provided no ordering information.',
          constantRaters,
        )
      : '',
    sampleSize(valid.length, rows.length).trimEnd(),
  ]
    .filter(Boolean)
    .join('\n\n')
}
