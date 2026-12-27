import type { DataRow } from '../../types'
import { PeerAnova } from '../statistics/anova/peer'
import { welchAnova } from '../statistics/anova/welch'
import type { PeerAnovaOptions } from './analysisOptions'
import { peerAnovaReport } from './analysisReports'
import { stat, table, interval, probability, sampleSize } from './analysisResult'
import {
  calculationBreaks,
  checkPairCount,
  numericColumns,
  splitGroups,
  uniqueVariables,
} from './groups'
import repeated from './r/repeated.R?raw'
import { runR } from './r/runtime'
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
  signal.throwIfAborted()
  uniqueVariables([value, group])
  const { groups: labels, data } = splitGroups(rows, value, group)
  checkPairCount(labels.length)
  const groups = labels.map(reportLabel)
  const pause = calculationBreaks(signal)
  const fit = welchAnova(data)
  const pairs: string[][] = []
  let omitted = false
  for (let i = 0; i < groups.length - 1; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const result = fit.compare(i, j)
      if (groups.length > 2 && result.df < 2) omitted = true
      pairs.push([
        groups[i],
        groups[j],
        stat(result.diff),
        stat(result.df),
        stat(result.q),
        probability(result.p),
        interval(result.low, result.high),
      ])
      await pause()
    }
  }
  const count = data.reduce((total, values) => total + values.length, 0)
  return [
    '## Welch 单因素方差分析',
    sampleSize(count, rows.length),
    `F(${fit.df1}, ${stat(fit.df2)}) = ${stat(fit.f)}，p = ${probability(fit.p)}。不假设各组方差相等。`,
    table(
      ['组别', 'n', '均值', '标准差'],
      fit.groups.map(({ n, mean, sd }, i) => [groups[i], n, stat(mean), stat(sd)]),
    ),
    '### Games–Howell 两两比较',
    '差值按 A 减 B 计算。p 值和区间使用学生化极差分布校正。' +
      (omitted
        ? '有比较的自由度小于 2，超出学生化极差分布的计算范围，已省略该对的 p 值和区间。'
        : ''),
    table(['组 A', '组 B', '差值', 'df', 'q', '校正 p', '95% CI'], pairs),
  ].join('\n\n')
}
