import type { DataRow } from '../../types'
import { adjustmentLabels } from './analysisOptions'
import {
  coefficient,
  probability,
  sampleSize,
  stat,
  table,
  type ReportChart,
} from './analysisResult'
import { completeRows, encodeGroups, numericColumns } from './groups'
import script from './r/anova.R?raw'
import { runR } from './r/runtime'
import type { Adjustment } from './rankReports'
import { reportLabel } from './reportLabel'

export type FactorialOptions = {
  factorA: string
  factorB: string
  value: string
  correction: Adjustment
}
export type MixedOptions = { group: string; variables: string[]; correction: Adjustment }

export async function factorialReport(
  rows: DataRow[],
  options: FactorialOptions | MixedOptions,
  signal: AbortSignal,
) {
  const mixed = 'variables' in options
  const { correction } = options
  const factorA = mixed ? options.group : options.factorA
  const factorB = mixed ? '测量时间' : options.factorB
  const variables = mixed ? options.variables : [options.value]
  if (mixed && variables.length < 2) throw new Error('请按测量顺序选择至少两个数值列')
  const valid = completeRows(rows, variables, mixed ? [factorA] : [factorA, factorB])
  const a = encodeGroups(valid, factorA),
    b = mixed ? { labels: variables, codes: [] } : encodeGroups(valid, factorB)
  const k = a.labels.length,
    m = b.labels.length
  if ((k * m * (k + m - 2)) / 2 > 10000)
    throw new Error('两两比较超过 10000 对，请减少分组水平或测量次数')
  const cells = Array<number>(mixed ? k : k * m).fill(0)
  a.codes.forEach((code, i) => cells[mixed ? code : code * m + b.codes[i]]++)
  if (mixed && cells.some((n) => n < 2))
    throw new Error('混合设计每组至少需要两名具有完整测量的被试')
  if (!mixed && cells.includes(0)) throw new Error('两因素设计中存在空单元格，无法估计完整交互模型')
  if (!mixed && valid.length <= cells.length)
    throw new Error('残差自由度不足，请增加每个组合的观测数')
  const columns = [a.codes, ...(mixed ? [] : [b.codes]), ...numericColumns(valid, variables)]
  const result = await runR(
    {
      script,
      columns,
      params: { mixed, correction },
      failure: '方差分析失败，请检查因子水平、样本量与组内变异',
    },
    signal,
  )
  const namesA = a.labels.map(reportLabel),
    namesB = b.labels.map(reportLabel)
  const x = reportLabel(factorA),
    w = reportLabel(factorB)
  const means = result.matrix('means'),
    counts = result.matrix('counts'),
    deviations = result.matrix('deviations')
  const main = result.matrix('main')
  const gg = mixed && m > 2
  const header = [
    '效应',
    'SS',
    'df₁',
    'df₂',
    '误差 MS',
    'F',
    'p',
    '偏 η²',
    ...(gg ? ['ε', 'GG df₁', 'GG df₂', 'GG p'] : []),
  ]
  function describe(
    label: string,
    [ss, d1, d2, mse, f, p, eta, eps, adjusted]: number[],
    within: boolean,
  ) {
    const corrected = within
      ? [stat(eps), stat(d1 * eps), stat(d2 * eps), probability(adjusted)]
      : ['—', '—', '—', '—']
    return [
      label,
      stat(ss),
      d1,
      d2,
      stat(mse),
      stat(f),
      probability(p),
      stat(eta),
      ...(gg ? corrected : []),
    ]
  }
  const parts = [
    `## ${mixed ? '混合设计' : '两因素被试间'}方差分析`,
    sampleSize(valid.length, rows.length) +
      (mixed
        ? `组间因素为“${x}”，组内因素按所选列顺序排列，每行代表一名被试。`
        : `因变量为“${reportLabel(options.value)}”，两个因素分别为“${x}”和“${w}”。`),
    '### 各组合的描述统计',
    table(
      [x, w, 'n', '均值', '标准差'],
      namesA.flatMap((av, i) =>
        namesB.map((bv, j) => [av, bv, counts[i][j], stat(means[i][j]), stat(deviations[i][j])]),
      ),
    ),
    '### 主效应与交互效应',
    '使用 III 型平方和。组样本量不等时，主效应按另一因素各水平等权的边际均值检验。',
    table(
      header,
      main.map((row, i) => describe([x, w, x + ' × ' + w][i], row, i > 0)),
    ),
  ]
  if (main.some((v) => !Number.isFinite(v[4])))
    parts.push('> 部分效应的误差项缺少变异，无法检验，相应统计量用“—”标记。')
  if (gg) {
    const [test, p, eps] = result.row('sphericity')
    parts.push(
      `Mauchly 球形性检验 W = ${stat(test)}，p = ${probability(p)}。Greenhouse–Geisser ε = ${stat(eps)}。若球形性不成立，请参考 GG 校正后的自由度和 p 值。`,
    )
  }
  const simple = result.matrix('simple')
  parts.push(
    '### 简单效应',
    (mixed
      ? '各组内分别做重复测量分析，各测量点分别比较组别。'
      : '各简单效应均使用完整模型的误差均方。') +
      `对所有简单效应一起做 ${adjustmentLabels[correction]} 校正。${gg ? '组内检验在多重校正前先校正球形性。' : ''}`,
    table(
      [...header, '校正 p'],
      simple.map((row, i) => [
        ...describe(
          i < k ? `${x} = ${namesA[i]} 时的 ${w}` : `${w} = ${namesB[i - k]} 时的 ${x}`,
          row,
          i < k,
        ),
        probability(row[9]),
      ]),
    ),
    '### 简单效应的两两比较',
    `差值为第一项减第二项。每个固定水平内分别使用 ${adjustmentLabels[correction]} 校正。${mixed ? '同组不同测量按行配对。' : ''}`,
    table(
      ['固定水平', '第一项', '第二项', '差值', 'SE', 'df', 't', '双侧 p', '校正 p'],
      result.matrix('pairs').map(([direction, level, i, j, d, se, df, t, p, adjusted]) => {
        const atA = direction === 1
        const names = atA ? namesB : namesA
        return [
          atA ? `${x} = ${namesA[level - 1]}` : `${w} = ${namesB[level - 1]}`,
          names[i - 1],
          names[j - 1],
          coefficient(d),
          coefficient(se),
          df,
          stat(t),
          probability(p),
          probability(adjusted),
        ]
      }),
    ),
  )
  const chart: ReportChart = {
    title: '交互图',
    x: factorB,
    y: mixed ? '均值' : options.value + ' 均值',
    categories: b.labels,
    series: a.labels.map((name, i) => ({ name: factorA + ' = ' + name, data: means[i] })),
  }
  return { report: parts.join('\n\n'), chart }
}
