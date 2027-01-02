import { roc } from 'psychpen/logistic'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { sampleSize, type ReportChart } from './analysisResult'
import { completeRows, encodeGroups } from './groups'
import { reportLabel } from './reportLabel'

export function rocReport(
  rows: DataRow[],
  {
    score,
    y,
    event,
    direction,
    cutoff,
  }: { score: string; y: string; event?: string; direction: 'high' | 'low'; cutoff?: number },
) {
  const valid = completeRows(rows, [score], [y])
  const { labels, codes } = encodeGroups(valid, y, 2)
  const target = event === undefined ? 1 : labels.indexOf(event)
  if (target < 0)
    throw new Error(
      tx('指定事件未出现在有效记录中', 'The chosen event is absent from the complete cases.'),
    )
  const {
    positive: pos,
    negative: neg,
    auc,
    se,
    ci,
    curve,
    best,
    selected,
  } = roc(
    valid.map((row) => Number(row[score])),
    codes.map((code) => Number(code === target)),
    { direction, cutoff },
  )
  function metrics({
    cutoff: threshold,
    sensitivity,
    specificity,
    youden,
    tp,
    fp,
    tn,
    fn,
  }: typeof best) {
    return [
      threshold,
      pub.bounded(sensitivity),
      pub.bounded(specificity),
      pub.bounded(youden),
      tp,
      fp,
      tn,
      fn,
    ]
  }
  const { table, tables } = pub.createTables()
  const report = [
    tx('## ROC 曲线分析', '## ROC analysis'),
    sampleSize(valid.length, rows.length) +
      tx(
        '事件为 {0} = {1}。{2} {3} 阈值时判为阳性。',
        'Event: {0} = {1}. Positive when {2} {3} cutoff.',
        reportLabel(y),
        reportLabel(labels[target]),
        reportLabel(score),
        direction === 'high' ? '≥' : '≤',
      ),
    table(
      'AUC',
      [
        tx('阳性', 'Positive'),
        tx('阴性', 'Negative'),
        'AUC',
        'DeLong SE',
        tx('近似 95% CI', 'Approx. 95% CI'),
      ],
      [
        [
          pos,
          neg,
          pub.bounded(auc, undefined, 3),
          pub.estimate(se),
          ci ? pub.boundedCI(...ci, 3) : '—',
        ],
      ],
    ),
    !ci &&
      tx(
        'DeLong 标准误为零，无法估计 AUC 置信区间。',
        'The DeLong standard error is zero, so the AUC confidence interval is unavailable.',
      ),
    table(
      tx('阈值与分类结果', 'Cutoffs and classification'),
      [
        tx('方法', 'Method'),
        tx('阈值', 'Cutoff'),
        tx('敏感度', 'Sensitivity'),
        tx('特异度', 'Specificity'),
        'Youden J',
        'TP',
        'FP',
        'TN',
        'FN',
      ],
      [
        [tx('最大 J', 'Maximum J'), ...metrics(best)],
        ...(selected ? [[tx('指定', 'Specified'), ...metrics(selected)]] : []),
      ],
    ),
    tx(
      '相同得分按半次正确计入 AUC。最大 J 阈值在本样本中选取，并列时取假阳性较少的一个。',
      'Tied scores receive half credit for AUC. The maximum J cutoff is selected in this sample. Ties favor fewer false positives.',
    ),
  ]
    .filter(Boolean)
    .join('\n\n')
  const chart: ReportChart = {
    title: tx('ROC 曲线', 'ROC curve'),
    x: tx('1 − 特异度', '1 − specificity'),
    y: tx('敏感度', 'Sensitivity'),
    series: [
      { name: 'ROC', data: curve },
      {
        name: tx('机会水平', 'Chance'),
        data: [
          [0, 0],
          [1, 1],
        ],
      },
    ],
  }
  return { report, chart, tables }
}
