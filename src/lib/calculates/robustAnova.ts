import type { DataRow } from '../../types'
import { PeerAnova } from '../statistics/anova/peer'
import type { PeerAnovaOptions } from './analysisOptions'
import { peerAnovaReport } from './analysisReports'
import { stat, table, interval, probability, sampleSize } from './analysisResult'
import { checkPairCount, numericColumns, completeRows, encodeGroups } from './groups'
import repeated from './r/repeated.R?raw'
import { runR } from './r/runtime'
import welch from './r/welch.R?raw'
import { reportLabel } from './reportLabel'

export async function repeatedAnalysis(
  rows: DataRow[],
  values: PeerAnovaOptions,
  signal: AbortSignal,
) {
  const summary = peerAnovaReport(rows, values)
  if (values.value.length === 2) return summary
  const columns = numericColumns(rows, values.value)
  const model = new PeerAnova(columns)
  const fit = await runR(
    {
      script: repeated,
      columns,
      params: { fValue: model.f },
      failure: '球形性检验失败，请检查配对测量和样本量',
    },
    signal,
  )
  const [w, p] = fit.row('test')
  const labels = values.value.map(reportLabel)
  const corrected = [
    '## 球形性与校正',
    Number.isFinite(p)
      ? `Mauchly W = ${stat(w)}，p = ${probability(p)}。`
      : '样本量不足或协方差矩阵奇异，无法可靠检验球形性。',
    '表 1 为未校正结果。球形性不成立时可参考 GG 校正。校正保留 F 值，调整自由度。HF 无法估计时显示“—”。',
    table(
      ['方法', 'ε', '分子 df', '分母 df', 'F', '校正 p'],
      fit
        .matrix('eps')
        .map(([e, d1, d2, q], i) => [
          i ? 'Huynh–Feldt (HF)' : 'Greenhouse–Geisser (GG)',
          stat(e),
          stat(d1),
          stat(d2),
          stat(model.f),
          probability(q),
        ]),
    ),
  ].join('\n\n')
  return [
    summary.replace('> 表 2 - 分析细节', corrected + '\n\n> 表 2 - 分析细节'),
    '## 配对比较 · Holm 校正',
    `按各对差值的标准差估计标准误，df = ${model.n - 1}。差值无变异时不检验。`,
    table(
      ['条件 A', '条件 B', '差值', 'SE', 't', '双侧 p', 'Holm p'],
      fit
        .matrix('pairs')
        .map(([a, b, d, se, t, pairP, adj]) => [
          labels[a - 1],
          labels[b - 1],
          stat(d),
          stat(se),
          stat(t),
          probability(pairP),
          probability(adj),
        ]),
    ),
  ].join('\n\n')
}
export async function welchAnalysis(
  rows: DataRow[],
  { value, group }: { value: string; group: string },
  signal: AbortSignal,
) {
  const valid = completeRows(rows, [value], [group])
  const { labels, codes } = encodeGroups(valid, group)
  checkPairCount(labels.length)
  const groups = labels.map(reportLabel)
  const [y] = numericColumns(valid, [value])
  const distinct = groups.map(() => new Set<number>())
  codes.forEach((v, i) => distinct[v].add(y[i]))
  if (distinct.some((s) => s.size < 2)) throw new Error('各组至少需要两条记录且组内有变异')
  const fit = await runR(
    {
      script: welch,
      columns: [codes, y],
      params: {},
      failure: 'Welch 方差分析失败，请检查组内变异和样本量',
    },
    signal,
  )
  const [f, d1, d2, p] = fit.row('test')
  if (!Number.isFinite(p)) throw new Error('无法估计 Welch 统计量，请检查组内方差')
  return [
    '## Welch 单因素方差分析',
    sampleSize(valid.length, rows.length),
    `F(${d1}, ${stat(d2)}) = ${stat(f)}，p = ${probability(p)}。不假设各组方差相等。`,
    table(
      ['组别', 'n', '均值', '标准差'],
      fit.matrix('groups').map(([n, m, s], i) => [groups[i], n, stat(m), stat(s)]),
    ),
    '### Games–Howell 两两比较',
    '差值按 A 减 B 计算。p 值和区间使用学生化极差分布校正。' +
      (groups.length > 2 && fit.matrix('pairs').some((pair) => pair[3] < 2)
        ? '有比较的自由度小于 2，超出 R 学生化极差分布的支持范围，已省略该对的 p 值和区间。'
        : ''),
    table(
      ['组 A', '组 B', '差值', 'df', 'q', '校正 p', '95% CI'],
      fit
        .matrix('pairs')
        .map(([a, b, d, df, q, pairP, l, h]) => [
          groups[a - 1],
          groups[b - 1],
          stat(d),
          stat(df),
          stat(q),
          probability(pairP),
          interval(l, h),
        ]),
    ),
  ].join('\n\n')
}
