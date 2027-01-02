import { oneWayContrasts, type OneWayAnova, type OneWayContrastOptions } from 'psychpen/anova'

import { tx } from '../locale'
import * as pub from '../publication/table'
import { contrastLabels, validateContrasts, type OneWayAnovaOptions } from './analysisOptions'

function trendName(degree: number) {
  if (degree === 1) return tx('线性', 'Linear')
  if (degree === 2) return tx('二次', 'Quadratic')
  if (degree === 3) return tx('三次', 'Cubic')
  return tx('{0} 次', 'Degree {0}', degree)
}

function contrastOptions(
  groups: string[],
  options: OneWayAnovaOptions,
): OneWayContrastOptions | undefined {
  validateContrasts(options)
  const { contrast: type, levels = [], coefficients = [], scores, degree, control } = options
  if (!type) return
  if (type === 'dunnett') {
    const index = groups.findIndex((label) => label === control)
    if (index < 0)
      throw new Error(
        tx('所选对照组没有有效记录', 'The selected control group has no valid observations.'),
      )
    return { type, control: index }
  }
  // Bind saved coefficients to labels even if the sheet uses a different group order.
  const order = groups.map((label) => levels.indexOf(label))
  if (levels.length !== groups.length || order.includes(-1))
    throw new Error(
      tx(
        '对比组别与有效组别不一致，请重新选择分组变量',
        'Contrast levels do not match the observed groups. Reselect the grouping variable.',
      ),
    )
  if (type === 'polynomial')
    return { type, degree, scores: order.map((i) => (scores ? scores[i] : i + 1)) }
  return { type, coefficients: coefficients.map((row) => order.map((i) => row[i])) }
}

export function oneWayContrastTables(
  model: OneWayAnova,
  groups: string[],
  options: OneWayAnovaOptions,
): pub.ResultTable[] | undefined {
  const spec = contrastOptions(groups, options)
  if (!spec) return
  const { df, rows } = oneWayContrasts(model, spec)
  const dunnett = spec.type === 'dunnett'
  const polynomial = spec.type === 'polynomial'
  const title = contrastLabels()[spec.type]
  const sample = {
    n: model.n,
    sample: tx('因变量和组别均有效的记录。', 'Complete cases for the outcome and group.'),
  }
  const labels = rows.map((row, i) =>
    dunnett
      ? groups[row.coefficients.indexOf(1)] + ' − ' + groups[spec.control]
      : polynomial
        ? trendName(i + 1)
        : tx('对比 {0}', 'Contrast {0}', i + 1),
  )
  const note = dunnett
    ? tx(
        'Dunnett 双侧检验控制本表各项比较的家族错误率。',
        'Two-sided Dunnett tests control the familywise error rate across these comparisons.',
      )
    : tx(
        '双侧检验。各对比的 p 值和区间均未校正。',
        'Two-sided tests. P values and intervals are unadjusted for multiple contrasts.',
      )
  const tables: pub.ResultTable[] = [
    {
      ...sample,
      id: 'oneWayContrasts',
      title,
      headers: [
        dunnett ? tx('组别 − 对照组', 'Group − control') : tx('对比', 'Contrast'),
        tx('估计值', 'Estimate'),
        'SE',
        'df',
        't',
        dunnett ? tx('校正 p', 'Adjusted p') : 'p',
        dunnett ? tx('95% 同时置信区间', '95% simultaneous CI') : tx('95% 置信区间', '95% CI'),
      ],
      confidence: 95,
      rows: rows.map(({ estimate, se, t, p, lower, upper }, i) => [
        labels[i],
        pub.value(estimate),
        pub.value(se),
        df,
        pub.value(t),
        pub.probability(p),
        pub.bounds(lower, upper, false),
      ]),
      notes: [note],
    },
  ]
  if (!dunnett) {
    tables.push({
      ...sample,
      id: 'oneWayWeights',
      title: tx('对比系数', 'Contrast coefficients'),
      headers: [tx('组别', 'Group'), ...(polynomial ? [tx('水平分数', 'Score')] : []), ...labels],
      rows: groups.map((group, i) => [
        group,
        ...(polynomial && spec.scores ? [spec.scores[i]] : []),
        ...rows.map((row) => (polynomial ? pub.value(row.coefficients[i]) : row.coefficients[i])),
      ]),
    })
  }
  return tables
}
