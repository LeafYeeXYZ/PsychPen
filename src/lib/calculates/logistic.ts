import type { DataRow } from '../../types'
import { c2p } from '../statistics/distribution'
import { binaryLogit } from '../statistics/regression/binary'
import { rankError, unstable } from '../statistics/regression/logitBase'
import { coefficient, stat, table, interval, probability, sampleSize } from './analysisResult'
import { calculationBreaks, completeRows, encodeGroups, numericColumns } from './groups'
import { reportLabel } from './reportLabel'

export const logisticKinds = {
  binary: '二元 Logistic',
  ordinal: '有序 Logistic',
  multinomial: '多项 Logistic',
}
interface LogisticOptions {
  y: string
  x?: string[]
  factor?: string
  reference?: string
  event?: string
  kind: keyof typeof logisticKinds
}
async function categorical(
  columns: number[][],
  kind: 'ordinal' | 'multinomial',
  signal: AbortSignal,
) {
  const [{ default: script }, { runR }] = await Promise.all([
    import('./r/logistic.R?raw'),
    import('./r/runtime'),
  ])
  const result = await runR(
    {
      script,
      columns,
      params: { kind },
      dependency: kind === 'ordinal' ? 'MASS' : 'nnet',
      failure: rankError,
    },
    signal,
  )
  if (result.has('unstable')) throw new Error(unstable)
  return {
    test: result.matrix('test'),
    likelihood: result.row('likelihood'),
    prediction: undefined,
  }
}

export async function logisticReport(
  rows: DataRow[],
  { y, x = [], factor, reference, event, kind }: LogisticOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (!x.length && !factor) throw new Error('请至少选择一个预测变量')
  const valid = completeRows(rows, x, factor ? [y, factor] : [y])
  const binary = kind === 'binary',
    ordered = kind === 'ordinal'
  const { labels, codes } = encodeGroups(valid, y, binary ? 2 : 20)
  if (!binary && labels.length < 3)
    throw new Error('请选择至少含三个水平的结果，两个水平请用二元模型')
  if (ordered && !valid.every((row) => typeof row[y] === 'number'))
    throw new Error('有序结果请用按顺序编码的数值列')
  const target = binary ? (event === undefined ? 1 : labels.indexOf(event)) : 0
  if (target < 0) throw new Error('指定事件未出现在有效记录中')
  const names = x.map(reportLabel)
  const columns = [
    binary ? codes.map((v) => Number(v === target)) : codes,
    ...(x.length ? numericColumns(valid, x) : []),
  ]
  let ref = ''
  if (factor) {
    const g = encodeGroups(valid, factor, 30)
    const base = reference === undefined ? 0 : g.labels.indexOf(reference)
    if (base < 0) throw new Error('参照水平未出现在有效记录中')
    ref = `分类变量 ${reportLabel(factor)} 的参照水平为 ${reportLabel(g.labels[base])}。`
    g.labels.forEach((v, j) => {
      if (j !== base) {
        names.push(reportLabel(factor) + ' = ' + reportLabel(v))
        columns.push(g.codes.map((c) => Number(c === j)))
      }
    })
  }
  if (valid.length <= columns.length || columns.length * labels.length > 500)
    throw new Error('样本量不足或模型参数过多')
  const fit = binary
    ? await binaryLogit(columns[0], columns.slice(1), x.length, calculationBreaks(signal))
    : await categorical(columns, kind, signal)
  const outcomes = labels.map(reportLabel)
  const [chi, df, aic, bic] = fit.likelihood
  if (!ordered) names.unshift('截距')
  const params = fit.test.map(([level, b, se, z, p], i) => {
    const cut = ordered && i >= names.length
    const name = cut
      ? `阈值 ${outcomes[i - names.length]} / ${outcomes[i - names.length + 1]}`
      : names[i % names.length]
    const comparison = ordered ? '累积' : binary ? outcomes[target] : outcomes[level]
    return [
      comparison,
      name,
      coefficient(b),
      coefficient(se),
      stat(z),
      probability(p),
      cut ? '—' : coefficient(Math.exp(b)),
      cut ? '—' : interval(Math.exp(b - 1.95996398454 * se), Math.exp(b + 1.95996398454 * se)),
    ]
  })
  const parts = [
    `## ${logisticKinds[kind]} 回归`,
    sampleSize(valid.length, rows.length) +
      `因变量 ${reportLabel(y)}。` +
      (binary
        ? `事件为 ${outcomes[target]}，对照为 ${outcomes[1 - target]}。`
        : ordered
          ? `从低到高为 ${outcomes.join('、')}。比例优势模型中正系数表示更倾向于高等级，请核查比例优势假设。`
          : `以 ${outcomes[0]} 为参照类别。`) +
      ref,
    table(
      ['似然比 χ²', 'df', 'p', 'AIC', 'BIC'],
      [[stat(chi), df, probability(c2p(Math.max(0, chi), df)), stat(aic), stat(bic)]],
    ),
    table(
      [
        '结果',
        '参数',
        'B',
        'SE',
        'z',
        'p',
        kind === 'multinomial' ? '相对风险比' : 'OR',
        '指数化 95% CI',
      ],
      params,
    ),
  ]
  if (fit.prediction) {
    const [p, l, h] = fit.prediction.prob
    parts.push(
      `数值预测变量取样本均值、分类变量取参照水平时，事件预测概率为 ${stat(p)}，95% CI ${interval(l, h)}。`,
      '### 样本内分类（阈值 0.5）',
      table(
        ['实际类别', '预测对照', '预测事件'],
        fit.prediction.counts.map((c, i) => [outcomes[i ? target : 1 - target], ...c]),
      ),
      '样本内分类结果未经过外部验证。',
    )
  }
  return parts.join('\n\n')
}
