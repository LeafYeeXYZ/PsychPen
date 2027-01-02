import { c2p } from 'psychpen/distributions'
import { binaryLogit, categoricalLogit } from 'psychpen/logistic'

import type { DataRow } from '../../types'
import { tx, type Translate } from '../locale.ts'
import * as pub from '../publication/table'
import { markBounded } from '../utils'
import { sampleSize } from './analysisResult'
import { calculationBreaks, completeRows, encodeGroups, numericColumns } from './groups'
import { reportLabel } from './reportLabel'

export const logisticKinds = (tr: Translate = tx) => ({
  binary: tr('二元 Logistic', 'Binary logistic'),
  ordinal: tr('有序 Logistic', 'Ordinal logistic'),
  multinomial: tr('多项 Logistic', 'Multinomial logistic'),
})
interface LogisticOptions {
  y: string
  x?: string[]
  factor?: string
  reference?: string
  event?: string
  kind: keyof ReturnType<typeof logisticKinds>
}

export async function logisticReport(
  rows: DataRow[],
  { y, x = [], factor, reference, event, kind }: LogisticOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (!x.length && !factor)
    throw new Error(tx('请至少选择一个预测变量', 'Select at least one predictor.'))
  const valid = completeRows(rows, x, factor ? [y, factor] : [y])
  const binary = kind === 'binary',
    ordered = kind === 'ordinal'
  const { labels, codes } = encodeGroups(valid, y, binary ? 2 : 20)
  if (!binary && labels.length < 3)
    throw new Error(
      tx(
        '请选择至少含三个水平的结果，两个水平请用二元模型',
        'Select an outcome with at least three levels. For two levels, use binary logistic regression.',
      ),
    )
  if (ordered && !valid.every((row) => typeof row[y] === 'number'))
    throw new Error(
      tx('有序结果请用按顺序编码的数值列', 'Code the ordinal outcome in increasing numeric order.'),
    )
  const target = binary ? (event === undefined ? 1 : labels.indexOf(event)) : 0
  if (target < 0)
    throw new Error(
      tx('指定事件未出现在有效记录中', 'The chosen event is absent from the complete cases.'),
    )
  const names = [...x]
  const columns = [
    binary ? codes.map((v) => Number(v === target)) : codes,
    ...(x.length ? numericColumns(valid, x) : []),
  ]
  let ref = ''
  if (factor) {
    const g = encodeGroups(valid, factor, 30)
    const base = reference === undefined ? 0 : g.labels.indexOf(reference)
    if (base < 0)
      throw new Error(
        tx('参照水平未出现在有效记录中', 'The reference level is absent from the complete cases.'),
      )
    ref = tx(
      '分类变量 {0} 的参照水平为 {1}。',
      'Reference for {0}: {1}. ',
      reportLabel(factor),
      reportLabel(g.labels[base]),
    )
    g.labels.forEach((v, j) => {
      if (j !== base) {
        names.push(factor + ' = ' + v)
        columns.push(g.codes.map((c) => Number(c === j)))
      }
    })
  }
  if (valid.length <= columns.length || columns.length * labels.length > 500)
    throw new Error(tx('样本量不足或模型参数过多', 'Too few cases for the specified model.'))
  const predictors = columns.slice(1)
  const fit = binary
    ? await binaryLogit(columns[0], predictors, x.length, calculationBreaks(signal))
    : await categoricalLogit(codes, predictors, labels.length, ordered, calculationBreaks(signal))
  const outcomes = labels.map(reportLabel)
  const frequencies = labels.map(() => 0)
  for (const code of codes) frequencies[code]++
  const { tables, table } = pub.createTables()
  const [chi, df, aic, bic] = fit.likelihood
  if (!ordered) names.unshift(tx('截距', 'Intercept'))
  let ratioOverflow = false
  const params = fit.test.map(([level, b, se, z, p], i) => {
    const cut = ordered && i >= names.length
    const name = cut
      ? tx(
          '阈值 {0} / {1}',
          'Threshold {0} / {1}',
          labels[i - names.length],
          labels[i - names.length + 1],
        )
      : names[i % names.length]
    const comparison = ordered ? tx('累积', 'Cumulative') : binary ? labels[target] : labels[level]
    const slope = !cut && (ordered || i % names.length !== 0)
    const ratio = Math.exp(b)
    const lower = Math.exp(b - 1.95996398454 * se)
    const upper = Math.exp(b + 1.95996398454 * se)
    const finite = lower > 0 && Number.isFinite(upper)
    if (slope && !finite) ratioOverflow = true
    return [
      comparison,
      name,
      pub.estimate(b),
      pub.estimate(se),
      pub.value(z),
      pub.probability(p),
      slope && ratio > 0 ? pub.estimate(ratio) : '—',
      slope && finite ? pub.bounds(lower, upper) : '—',
    ]
  })
  const parts = [
    tx('## {0} 回归', '## {0} regression', logisticKinds()[kind]),
    sampleSize(valid.length, rows.length) +
      tx('因变量 {0}。', 'Outcome: {0}. ', reportLabel(y)) +
      (binary
        ? tx(
            '事件为 {0}，对照为 {1}。',
            'Event: {0}. Control: {1}. ',
            outcomes[target],
            outcomes[1 - target],
          )
        : ordered
          ? tx(
              '从低到高为 {0}。比例优势模型中正系数对应更高的等级。',
              'Ascending levels: {0}. Positive coefficients favor higher categories under proportional odds. ',
              outcomes.join(tx('、', ', ')),
            )
          : tx('以 {0} 为参照类别。', 'Reference category: {0}. ', outcomes[0])) +
      ref +
      tx(
        '各类样本量为 {0}。',
        'Category counts: {0}.',
        outcomes.map((name, i) => name + ' (' + frequencies[i] + ')').join(tx('、', ', ')),
      ),
    tx(
      '似然比检验与不含预测变量的模型比较。',
      'The likelihood-ratio test compares the fitted model with a model without predictors.',
    ),
    table(
      tx('模型拟合', 'Model fit'),
      [tx('似然比 χ²', 'Likelihood-ratio χ²'), 'df', 'p', 'AIC', 'BIC'],
      [
        [
          pub.value(chi),
          df,
          pub.probability(c2p(Math.max(0, chi), df)),
          pub.value(aic),
          pub.value(bic),
        ],
      ],
    ),
    table(
      tx('回归系数', 'Regression coefficients'),
      [
        tx('结果', 'Result'),
        tx('参数', 'Parameter'),
        'B',
        'SE',
        'z',
        'p',
        kind === 'multinomial' ? tx('相对风险比', 'Relative risk ratio') : 'OR',
        '95% Wald CI',
      ],
      params,
    ),
    tx(
      '仅对预测变量报告比值和逐项 Wald 区间。',
      'Ratios and pointwise Wald intervals are reported for predictors only.',
    ),
  ]
  if (ratioOverflow)
    parts.push(
      tx(
        '超出数值范围的比值或区间以“—”表示。',
        'Dashes mark ratios or intervals outside the numeric range.',
      ),
    )
  if (fit.prediction) {
    const [p, l, h] = fit.prediction.prob
    const settings = [
      x.length && tx('数值预测变量取样本均值', 'numeric predictors at their means'),
      factor && tx('分类变量取参照水平', 'the categorical predictor at its reference level'),
    ].filter(Boolean)
    parts.push(
      tx(
        '{2}时，事件预测概率为 {0}，95% CI {1}。',
        'With {2}, the predicted event probability is {0}, 95% CI {1}.',
        markBounded(p),
        pub.display(pub.boundedCI(l, h), true),
        settings.join(tx('、', ' and ')),
      ),
      tx(
        '### 样本内分类（预测概率 ≥ .50 判为事件）',
        '### In-sample classification (event if predicted probability ≥ .50)',
      ),
      table(
        tx('样本内分类', 'In-sample classification'),
        [
          tx('实际类别', 'Observed class'),
          tx('预测对照', 'Predicted control'),
          tx('预测事件', 'Predicted event'),
        ],
        fit.prediction.counts.map((c, i) => [labels[i ? target : 1 - target], ...c]),
      ),
    )
  }
  return { report: parts.join('\n\n'), tables }
}
