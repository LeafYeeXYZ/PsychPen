import { outliers } from 'psychpen/outliers'

import { tx } from '../locale'
import {
  compound,
  estimate,
  formatted,
  probability,
  tableMarkdown,
  type Cell,
  type ResultTable,
} from '../publication/table'
import { formatStatistic, proportionLabel } from '../utils'
import type { AnalysisOutput } from './analysisResult'
import { detailCsv } from './detailCsv'
import { outlierDefaults } from './outlierSettings'
import { reportLabel } from './reportLabel'
import type { OutlierInput } from './runOutliers'
import { rowNumberLabel } from './sourceRows'

const preview = 30

function score(x: number | undefined, thresholds: number[]) {
  return x === undefined ? '—' : formatted(x, formatStatistic(x, 3, false, thresholds))
}

export function outlierReport({ columns, indices, options }: OutlierInput): AnalysisOutput {
  const { variables, methods, z, iqr, mad, alpha } = { ...outlierDefaults, ...options }
  const result = outliers(columns, options)
  const { mahalanobis: joint } = result
  const useZ = methods.includes('z')
  const useIqr = methods.includes('iqr')
  const useMad = methods.includes('mad')
  const univariate = useZ || useIqr || useMad
  const n = columns[0].length
  const rowLabel = rowNumberLabel(indices)
  const rowNumber = (i: number) => indices?.[i] ?? i + 1
  const variable = tx('变量', 'Variable')
  const flags = tx('标记', 'Flagged')
  const modified = tx('修正 Z', 'Modified Z')
  const sample = tx('各列分别使用有效值。', 'Each column uses its observed values.')
  const parts = [tx('## 异常值分析', '## Outlier analysis')]
  const tables: ResultTable[] = []
  const fences = result.columns.map(({ iqr: range }, k) => {
    if (!range) return { cell: '—', thresholds: [] }
    const limits = [range.lower, range.upper]
    const shown = range.flagged.slice(0, preview).map((i) => columns[k][i] ?? NaN)
    const printed = limits.map((x) =>
      formatStatistic(x, 3, false, [...shown, ...limits.filter((limit) => limit !== x)]),
    )
    return {
      cell: compound(
        limits,
        [tx('下限', 'Lower'), tx('上限', 'Upper')],
        '[' + printed.join(', ') + ']',
      ),
      thresholds: [...limits, ...printed.map(Number)],
    }
  })
  function add(table: ResultTable) {
    tables.push(table)
    parts.push('### ' + table.title, tableMarkdown(table))
  }
  const checked = result.columns.some((c) => c.z || c.iqr || c.mad) || (joint && !joint.issue)
  parts.push(
    checked
      ? tx(
          '{0} 条记录中有 {1} 条被标记，重复标记只计一次。',
          '{1} of {0} rows were flagged, counting each row once.',
          n,
          result.flagged.length,
        )
      : tx('所选方法均无法判定异常值。', 'None of the selected checks could be evaluated.'),
  )

  if (univariate) {
    parts.push(sample)
    const notes = []
    if (result.columns.some((c) => (useZ && !c.z) || (useIqr && !c.iqr) || (useMad && !c.mad)))
      notes.push(
        tx(
          '横线表示有效值不足两个，或计算分数所需的标准差、MAD 为零。',
          'Dashes indicate fewer than two values or a zero SD or MAD for the corresponding score.',
        ),
      )
    add({
      id: 'outlierCounts',
      title: tx('单变量标记数', 'Univariate flag counts'),
      sample,
      notes,
      headers: [
        variable,
        tx('有效值数', 'Valid n'),
        ...(useZ ? ['|Z| > ' + z] : []),
        ...(useIqr
          ? [tx('围栏（{0} × IQR）', 'Fences ({0} × IQR)', iqr), tx('围栏外', 'Outside')]
          : []),
        ...(useMad ? ['|' + modified + '| > ' + mad] : []),
      ],
      rows: result.columns.map((c, k) => [
        variables[k],
        c.n,
        ...(useZ ? [c.z?.flagged.length ?? '—'] : []),
        ...(useIqr ? [fences[k].cell, c.iqr?.flagged.length ?? '—'] : []),
        ...(useMad ? [c.mad?.flagged.length ?? '—'] : []),
      ]),
    })
    parts.push(...notes)
  }

  if (joint) {
    const jointSample = tx(
      '马氏距离采用完整记录的样本协方差。',
      'Mahalanobis distances use the sample covariance of complete cases.',
    )
    if (!univariate) parts.push(variables.map(reportLabel).join(tx('、', ', ')))
    const shown = joint.flagged.slice(0, preview)
    const cutoff = formatStatistic(
      joint.critical,
      3,
      false,
      shown.map((i) => joint.squared[i]),
    )
    const note =
      joint.issue === 'insufficient'
        ? tx(
            '完整记录数须大于变量数，未计算马氏距离。',
            'Mahalanobis distance requires more complete cases than variables.',
          )
        : joint.issue === 'singular'
          ? tx(
              '完整记录中有常数列或变量共线，未计算马氏距离。',
              'A constant column or collinearity among complete cases prevented calculation of Mahalanobis distance.',
            )
          : tx(
              'D² 超过临界值时标记。p 为近似卡方右尾概率，未对多行筛查作校正。',
              'Rows with D² above the cutoff are flagged. The approximate chi-square upper-tail probabilities are unadjusted across rows.',
            )
    add({
      id: 'mahalanobis',
      title: tx('多变量筛查', 'Multivariate screening'),
      sample: jointSample,
      notes: [note],
      headers: [tx('完整记录', 'Complete cases'), 'df', 'α', tx('D² 临界值', 'D² cutoff'), flags],
      rows: [
        [
          joint.n,
          joint.df,
          formatted(alpha, proportionLabel(alpha)),
          formatted(joint.critical, cutoff),
          joint.issue ? '—' : joint.flagged.length,
        ],
      ],
    })
    parts.push(jointSample, note)
    if (joint.flagged.length)
      add({
        id: 'mahalanobisRows',
        title: tx('马氏距离异常的记录', 'Rows flagged by Mahalanobis distance'),
        sample: jointSample,
        headers: [rowLabel, 'D', 'D²', 'p'],
        rows: shown.map((i) => [
          rowNumber(i),
          estimate(Math.sqrt(joint.squared[i])),
          score(joint.squared[i], [joint.critical, Number(cutoff)]),
          probability(joint.p[i], '—', alpha),
        ]),
      })
  }

  const details: Cell[][] = []
  const labels = [rowLabel, flags]
  const checks = result.columns.map((c, k) => {
    if (univariate) {
      const name = variables[k]
      labels.push(name)
      if (useZ) labels.push(name + ' · Z')
      if (useMad) labels.push(name + ' · ' + modified)
      labels.push(name + ' · ' + flags)
    }
    return { z: new Set(c.z?.flagged), iqr: new Set(c.iqr?.flagged), mad: new Set(c.mad?.flagged) }
  })
  if (joint) labels.push('D', 'D²', 'p', tx('多变量标记', 'Multivariate flag'))
  const jointRows = new Set(joint?.flagged)
  const any = new Set(result.flagged)
  let count = 0
  function* records() {
    for (let i = 0; i < n; i++) {
      const row: (string | number | undefined)[] = [rowNumber(i), undefined]
      let assessed = false
      if (univariate)
        for (const [k, c] of result.columns.entries()) {
          const x = columns[k][i]
          const reasons = []
          if (checks[k].z.has(i)) reasons.push('Z')
          if (checks[k].iqr.has(i)) reasons.push('IQR')
          if (checks[k].mad.has(i)) reasons.push('MAD')
          const label = reasons.join(' / ')
          const valid = x !== undefined && (c.z || c.iqr || c.mad)
          if (valid) assessed = true
          const standard = c.z?.scores[i]
          const robust = c.mad?.scores[i]
          row.push(x)
          if (useZ) row.push(x === undefined ? undefined : standard)
          if (useMad) row.push(x === undefined ? undefined : robust)
          row.push(valid ? label || 0 : undefined)
          if (label && count++ < preview)
            details.push([
              rowNumber(i),
              variables[k],
              score(x, fences[k].thresholds),
              ...(useZ ? [score(standard, [-z, z])] : []),
              ...(useMad ? [score(robust, [-mad, mad])] : []),
              label,
            ])
        }
      if (joint) {
        const d2 = joint.squared[i]
        if (Number.isFinite(d2)) {
          assessed = true
          row.push(Math.sqrt(d2), d2, joint.p[i], Number(jointRows.has(i)))
        } else row.push(undefined, undefined, undefined, undefined)
      }
      if (assessed) row[1] = Number(any.has(i))
      yield row
    }
  }
  const attachment = detailCsv(labels, records())
  if (details.length)
    add({
      id: 'outlierRows',
      title: tx('单变量异常值', 'Flagged values'),
      sample,
      headers: [
        rowLabel,
        variable,
        tx('观测值', 'Value'),
        ...(useZ ? ['Z'] : []),
        ...(useMad ? [modified] : []),
        tx('判定依据', 'Flagged by'),
      ],
      rows: details,
    })
  if (count > preview || (joint?.flagged.length ?? 0) > preview)
    parts.push(
      tx(
        '每张明细表最多列出前 {0} 项，完整结果可下载。',
        'Each detail table shows up to {0} entries. Download the details for all rows.',
        preview,
      ),
    )
  return { report: parts.join('\n\n'), tables, attachment }
}
