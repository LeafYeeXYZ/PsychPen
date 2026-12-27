import type { DataRow } from '../../types'
import { pairedDifference, sphericity } from '../statistics/anova/repeated'
import { welchAnova } from '../statistics/anova/welch'
import { adjust } from './adjust'
import type { PeerAnovaOptions } from './analysisOptions'
import { peerAnovaFit } from './analysisReports'
import { stat, table, interval, probability, sampleSize } from './analysisResult'
import { calculationBreaks, checkPairCount, splitGroups, uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'

export async function repeatedAnalysis(
  rows: DataRow[],
  values: PeerAnovaOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const pause = calculationBreaks(signal)
  const { model, report: summary } = peerAnovaFit(rows, values)
  if (model.k === 2) return summary
  const labels = values.value.map(reportLabel)
  const distances = labels.map(() => new Float64Array(model.k))
  const pairs: string[][] = []
  const ps: number[] = []
  for (let i = 0; i < model.k - 1; i++) {
    for (let j = i + 1; j < model.k; j++) {
      const pair = pairedDifference(model.values[i], model.values[j])
      distances[i][j] = distances[j][i] = pair.variance
      ps.push(pair.p)
      pairs.push([
        labels[i],
        labels[j],
        stat(pair.diff),
        stat(pair.se),
        stat(pair.t),
        probability(pair.p),
      ])
      await pause()
    }
  }
  signal.throwIfAborted()
  adjust(ps, 'holm', 'valid').forEach((p, i) => pairs[i].push(probability(p)))
  const { w, p, corrections } = sphericity(distances, model.n, model.f)
  const corrected = [
    '## 球形性与校正',
    Number.isFinite(p)
      ? `Mauchly W = ${stat(w)}，p = ${probability(p)}。`
      : '样本量不足或协方差矩阵奇异，无法可靠检验球形性。',
    '表 1 为未校正结果。球形性不成立时可参考 GG 校正。校正保留 F 值，调整自由度。HF 无法估计时显示“—”。',
    table(
      ['方法', 'ε', '分子 df', '分母 df', 'F', '校正 p'],
      corrections.map(({ epsilon, df1, df2, p: adjusted }, i) => [
        i ? 'Huynh–Feldt (HF)' : 'Greenhouse–Geisser (GG)',
        stat(epsilon),
        stat(df1),
        stat(df2),
        stat(model.f),
        probability(adjusted),
      ]),
    ),
  ].join('\n\n')
  return [
    summary.replace('> 表 2 - 分析细节', corrected + '\n\n> 表 2 - 分析细节'),
    '## 配对比较 · Holm 校正',
    `按各对差值的标准差估计标准误，df = ${model.n - 1}。差值无变异时不检验。`,
    table(['条件 A', '条件 B', '差值', 'SE', 't', '双侧 p', 'Holm p'], pairs),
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
