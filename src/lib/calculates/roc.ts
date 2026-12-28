import { vari } from 'psychpen/descriptive'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { interval, sampleSize, stat, table, type ReportChart } from './analysisResult'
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
  const signed = direction === 'high' ? 1 : -1
  const counts = new Map<number, [number, number]>()
  let pos = 0
  valid.forEach((row, i) => {
    const v = Number(row[score])
    const pair = counts.get(v) ?? [0, 0]
    const idx = Number(codes[i] === target)
    pair[idx]++
    pos += idx
    counts.set(v, pair)
  })
  const neg = valid.length - pos
  if (Math.min(pos, neg) < 2)
    throw new Error(tx('每类至少需要两条记录', 'Each class needs at least two observations.'))
  const x: number[] = [],
    z: number[] = []
  let tp = 0,
    fp = 0,
    auc = 0
  const curve: [number, number][] = [[0, 0]]
  const points = Array.from(counts.keys())
    .toSorted((a, b) => signed * (b - a))
    .map((v) => {
      const [b, a] = counts.get(v) ?? [0, 0]
      const pr = (neg - fp - b / 2) / neg
      const nr = (tp + a / 2) / pos
      auc += (a * pr) / pos
      for (let i = 0; i < a; i++) x.push(pr)
      for (let i = 0; i < b; i++) z.push(nr)
      tp += a
      fp += b
      curve.push([fp / neg, tp / pos])
      return { v, tp, fp, j: tp / pos - fp / neg }
    })
  const best = points.reduce((a, b) => (a.j >= b.j ? a : b))
  const se = Math.sqrt(vari(x) / pos + vari(z) / neg)
  function metrics(v: number, t: number, f: number) {
    return [v, stat(t / pos), stat(1 - f / neg), stat(t / pos - f / neg), t, f, neg - f, pos - t]
  }
  const chosen =
    typeof cutoff === 'number' ? points.findLast((p) => (p.v - cutoff) * signed >= 0) : null
  const report = [
    tx('## ROC 曲线分析', '## ROC analysis'),
    sampleSize(valid.length, rows.length) +
      tx(
        '事件为 {0} = {1}。{2} {3} 阈值时判为阳性。',
        'Event: {0} = {1}. Positive when {2} {3} cutoff.',
        reportLabel(y),
        reportLabel(labels[target]),
        reportLabel(score),
        signed > 0 ? '≥' : '≤',
      ),
    table(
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
          stat(auc),
          stat(se),
          se > 0 ? interval(Math.max(0, auc - 1.96 * se), Math.min(1, auc + 1.96 * se)) : '—',
        ],
      ],
    ),
    table(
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
        [tx('最大 J', 'Maximum J'), ...metrics(best.v, best.tp, best.fp)],
        ...(typeof cutoff === 'number'
          ? [[tx('指定', 'Specified'), ...metrics(cutoff, chosen?.tp ?? 0, chosen?.fp ?? 0)]]
          : []),
      ],
    ),
    tx(
      '相同得分按半次正确计入 AUC。若多个观测阈值并列，取假阳性较少的一个。',
      'Tied scores receive half credit for AUC. Ties between cutoffs favor fewer false positives.',
    ),
  ].join('\n\n')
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
  return { report, chart }
}
