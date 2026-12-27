import type { DataRow } from '../../types'
import { vari } from '../statistics/base'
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
  if (target < 0) throw new Error('指定事件未出现在有效记录中')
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
  if (Math.min(pos, neg) < 2) throw new Error('每类至少需要两条记录')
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
    '## ROC 曲线分析',
    sampleSize(valid.length, rows.length) +
      `事件为 ${reportLabel(y)} = ${reportLabel(labels[target])}。${reportLabel(score)} ${signed > 0 ? '≥' : '≤'} 阈值时判为阳性。`,
    table(
      ['阳性', '阴性', 'AUC', 'DeLong SE', '近似 95% CI'],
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
      ['方法', '阈值', '敏感度', '特异度', 'Youden J', 'TP', 'FP', 'TN', 'FN'],
      [
        ['最大 J', ...metrics(best.v, best.tp, best.fp)],
        ...(typeof cutoff === 'number'
          ? [['指定', ...metrics(cutoff, chosen?.tp ?? 0, chosen?.fp ?? 0)]]
          : []),
      ],
    ),
    '相同得分按半次正确计入 AUC。若多个观测阈值并列，取假阳性较少的一个。样本内优选阈值仍需独立验证。',
  ].join('\n\n')
  const chart: ReportChart = {
    title: 'ROC 曲线',
    x: '1 − 特异度',
    y: '敏感度',
    series: [
      { name: 'ROC', data: curve },
      {
        name: '机会水平',
        data: [
          [0, 0],
          [1, 1],
        ],
      },
    ],
  }
  return { report, chart }
}
