import { discriminantAnalysis } from 'psychpen/discriminant'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { bounded, estimate, tableMarkdown, value, type ResultTable } from '../publication/table'
import { complete, derivedColumn, sampleNote, type MultivariateSample } from './multivariateData'
import { reportLabel } from './reportLabel'

export interface DiscriminantOptions {
  variables: string[]
  group: string
  method: 'lda' | 'qda'
  prior: 'empirical' | 'equal'
  folds?: number
  seed: number
}

export function buildDiscriminant(
  rows: DataRow[] | MultivariateSample,
  options: DiscriminantOptions,
) {
  const { variables, group, method, prior, seed, folds } = options
  const { indices, data, groups: rawGroups } = complete(rows, variables, group)
  const n = indices.length
  const labels = new Map<string, number | string>()
  const groups = rawGroups.map((raw) => {
    const label = String(raw)
    if (!labels.has(label)) labels.set(label, raw)
    return label
  })
  const fit = discriminantAnalysis(data, groups, { method, prior, seed, folds })
  const { levels, validation, training } = fit
  const sample = sampleNote(n, rows.length)
  const accuracy: ResultTable = {
    id: 'discriminantAccuracy',
    title: tx('分类表现', 'Classification performance'),
    n,
    sample,
    headers: [tx('评估方式', 'Evaluation'), tx('准确率（%）', 'Accuracy (%)')],
    rows: [
      [
        tx('分层 {0} 折交叉验证', 'Stratified {0}-fold cross-validation', fit.folds),
        value(validation.accuracy * 100),
      ],
      [tx('训练样本', 'Training sample'), value(training.accuracy * 100)],
    ],
  }
  function confusion(id: string, title: string, counts: number[][]): ResultTable {
    return {
      id,
      title,
      n,
      sample,
      headers: [
        tx('实际组别', 'Actual group'),
        ...levels.map((v) => tx('预测为 {0}', 'Predicted {0}', v)),
      ],
      rows: levels.map((level, i) => [level, ...counts[i]]),
    }
  }
  const tables: ResultTable[] = [
    accuracy,
    confusion(
      'discriminantValidation',
      tx('交叉验证混淆矩阵', 'Cross-validation confusion matrix'),
      validation.confusion,
    ),
    confusion(
      'discriminantTraining',
      tx('训练样本混淆矩阵', 'Training confusion matrix'),
      training.confusion,
    ),
    {
      id: 'discriminantGroups',
      title: tx('全样本先验概率与各组均值', 'Full-sample priors and group means'),
      n,
      sample,
      headers: [group, 'n', tx('先验概率', 'Prior probability'), ...variables],
      rows: levels.map((level, i) => [
        level,
        fit.counts[i],
        bounded(fit.priors[i]),
        ...fit.means[i].map((v) => estimate(v)),
      ]),
    },
  ]
  const report = [
    method === 'lda'
      ? tx('## 线性判别分析（LDA）', '## Linear discriminant analysis (LDA)')
      : tx('## 二次判别分析（QDA）', '## Quadratic discriminant analysis (QDA)'),
    tx('N = {0}。{1}', 'N = {0}. {1}', n, sample),
    tableMarkdown(accuracy),
    tx(
      '按 {0} 分层划分各折，随机种子为 {1}。',
      'Folds were stratified by {0} using seed {1}. ',
      reportLabel(group),
      seed,
    ) +
      (prior === 'empirical'
        ? tx(
            '每折按训练样本中的组别占比估计先验概率。',
            'Each fold uses the group proportions in its training sample as priors.',
          )
        : tx('各组先验概率相等。', 'Groups have equal prior probabilities.')),
    ...tables.slice(1).flatMap((table) => ['### ' + table.title, tableMarkdown(table)]),
  ].join('\n\n')
  const derived = [
    derivedColumn(
      'DA_predicted',
      validation.predicted.map((v) => labels.get(v) ?? v),
      indices,
      rows.length,
    ),
    ...levels.map((level, j) =>
      derivedColumn(
        'DA_P_' + level,
        validation.probabilities.map((row) => row[j]),
        indices,
        rows.length,
      ),
    ),
  ]
  return { report, tables, derived }
}
