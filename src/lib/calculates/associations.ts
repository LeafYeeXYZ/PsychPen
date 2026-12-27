import type { DataRow } from '../../types'
import * as pub from '../publication/table'
import { sp } from '../statistics/base'
import { unitResidual } from '../statistics/correlation/partial'
import { PearsonCorrTest } from '../statistics/correlation/pearson'
import { t2p, z2p } from '../statistics/distribution'
import { mcnemar } from '../statistics/nonparam/mcnemar'
import type { Correction } from './adjust'
import { adjust, correlationCorrections } from './adjust'
import { stat, probability, table, sampleSize } from './analysisResult'
import {
  calculationBreaks,
  splitGroups,
  checkPairCount,
  completeRows,
  encodeGroups,
  numericColumns,
  sortGroupLabels,
} from './groups'
import { runR } from './r/runtime'
import { reportLabel } from './reportLabel'

type PartialOptions = { variables: string[]; controls: string[]; correction?: Correction }

export async function partialAnalysis(
  rows: DataRow[],
  { variables, controls, correction = 'holm' }: PartialOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (variables.length < 2 || !controls.length)
    throw new Error('请至少选择两个相关变量和一个控制变量')
  checkPairCount(variables.length)
  const all = [...controls, ...variables]
  const valid = completeRows(rows, all)
  const df = valid.length - controls.length - 2
  if (df < 1) throw new Error('有效样本数须大于控制变量数加 2')
  const basis: Float64Array[] = []
  const residuals: Float64Array[] = []
  const matrix = variables.map(() => variables.map(() => 1))
  const pairs: pub.Cell[][] = []
  const ps: number[] = []
  const width = df > 1 ? 1.959963984540054 / Math.sqrt(df - 1) : NaN
  const pause = calculationBreaks(signal)
  for (const name of all) {
    const control = basis.length < controls.length
    const x = new Float64Array(valid.length)
    for (let i = 0; i < valid.length; i++) x[i] = Number(valid[i][name])
    unitResidual(x, basis, control)
    if (control) basis.push(x)
    else residuals.push(x)
    await pause()
  }
  for (let i = 0; i < variables.length - 1; i++) {
    for (let j = i + 1; j < variables.length; j++) {
      const r = Math.min(1, Math.max(-1, sp(residuals[i], residuals[j], [0, 0])))
      matrix[i][j] = matrix[j][i] = r
      const z = Math.atanh(r)
      const p = t2p(r * Math.sqrt(df / (1 - r * r)), df)
      ps.push(p)
      pairs.push([
        variables[i],
        variables[j],
        pub.value(r),
        pub.bounds(Math.tanh(z - width), Math.tanh(z + width)),
        pub.probability(p),
      ])
    }
    await pause()
  }
  adjust(ps, correction).forEach((p, i) => pairs[i].push(pub.probability(p)))
  const sample = {
    n: valid.length,
    sample: '排除所选列缺失的记录。共同控制 ' + controls.join('、') + '，df = ' + df + '。',
    correction: correlationCorrections[correction],
  }
  const tables: pub.ResultTable[] = [
    {
      ...sample,
      id: 'matrix',
      title: 'Pearson 偏相关矩阵',
      headers: ['偏相关', ...variables],
      rows: matrix.map((row, i) => [variables[i], ...row.map((x) => pub.value(x))]),
    },
    {
      ...sample,
      id: 'pairs',
      title: '偏相关检验',
      headers: ['变量 A', '变量 B', '偏相关', '95% CI', '双侧 p', '调整后 p'],
      confidence: 95,
      rows: pairs,
      notes: ['95% 区间为逐对 Fisher z 近似，df ≤ 1 时不报告。'],
    },
  ]
  const report = [
    '## Pearson 偏相关矩阵',
    sampleSize(valid.length, rows.length) +
      `共同控制 ${controls.map(reportLabel).join('、')}。df = ${df}，采用 ${correlationCorrections[correction]}。95% 区间为逐对 Fisher z 近似，df ≤ 1 时不报告。`,
    ...tables.map((t) => pub.tableMarkdown(t)),
  ].join('\n\n')
  return { report, tables }
}

export function compareCorrelations(
  rows: DataRow[],
  { x, y, group }: { x: string; y: string; group: string },
) {
  const valid = completeRows(rows, [x, y], [group])
  const { codes, labels } = encodeGroups(valid, group, 2)
  const result = labels.map((_, i) => {
    const [a, b] = numericColumns(
      valid.filter((_row, j) => codes[j] === i),
      [x, y],
    )
    if (a.length < 4) throw new Error('每个独立组至少需要四对数据')
    const { r } = new PearsonCorrTest(a, b, 0.05)
    if (!(Math.abs(r) < 1)) throw new Error('完全相关时无法作 Fisher z 比较')
    return { n: a.length, r, z: Math.atanh(r) }
  })
  const [a, b] = result
  const z = (a.z - b.z) / Math.sqrt(1 / (a.n - 3) + 1 / (b.n - 3))
  return [
    '## 两独立组的相关系数比较',
    `比较 ${reportLabel(x)} 与 ${reportLabel(y)} 的 Pearson 相关。按第一组减第二组进行 Fisher z 检验。`,
    table(
      ['组别', 'n', 'r', 'Fisher z'],
      result.map(({ n, r, z: transform }, i) => [
        reportLabel(labels[i]),
        n,
        stat(r),
        stat(transform),
      ]),
    ),
    `Δr = ${stat(a.r - b.r)}，z = ${stat(z)}，双侧 p = ${probability(2 * z2p(-Math.abs(z)))}。`,
  ].join('\n\n')
}

export async function shapiroReport(
  rows: DataRow[],
  { variables, group }: { variables: string[]; group?: string },
  signal: AbortSignal,
) {
  if (!variables.length || (group && variables.length !== 1))
    throw new Error('按组时请选择一个数值变量')
  const groups = group ? splitGroups(rows, variables[0], group) : undefined
  const names = (groups?.groups ?? variables).map(reportLabel)
  const data = groups?.data ?? variables.map((v) => numericColumns(rows, [v])[0])
  if (data.some((y) => y.length < 3 || y.length > 5000 || y.every((v) => v === y[0])))
    throw new Error('每组或每列须有 3 至 5000 个有效值且存在变异')
  const fit = await runR(
    {
      columns: [data.flat()],
      params: { sizes: data.map((y) => y.length) },
      script:
        'output <- list(test=t(vapply(split(dat[[1]], rep(seq_along(sizes), sizes)),function(y) {s <- shapiro.test(y); c(s$statistic,s$p.value)},numeric(2))))',
      failure: 'Shapiro–Wilk 检验失败',
    },
    signal,
  )
  return [
    '## Shapiro–Wilk 正态性检验',
    group
      ? `按 ${reportLabel(group)} 比较 ${reportLabel(variables[0])}。`
      : '按列分别去除缺失记录。',
    table(
      [group ? '组别' : '变量', 'n', 'W', 'p'],
      fit.matrix('test').map(([w, p], i) => [names[i], data[i].length, stat(w), probability(p)]),
    ),
    '未拒绝正态性假设时，仍请结合 Q-Q 图判断。',
  ].join('\n\n')
}

export function pairedCategories(rows: DataRow[], variables: string[], max: number) {
  if (variables.length !== 2) throw new Error('请选择两列配对分类数据')
  const valid = completeRows(rows, [], variables)
  const [a, b] = variables
  const values = new Set<string>()
  let numeric = true
  for (const row of valid) {
    if (typeof row[a] !== 'number' || typeof row[b] !== 'number') numeric = false
    values.add(String(row[a])).add(String(row[b]))
    if (values.size > max) break
  }
  const labels = sortGroupLabels(values, numeric)
  if (labels.length < 2 || labels.length > max)
    throw new Error(
      `两列合并后须有 ${max === 2 ? '两个' : '2 至 ' + max + ' 个'}不同类别，编码须一致`,
    )
  const index = new Map(labels.map((s, i) => [s, i]))
  const counts = labels.map(() => labels.map(() => 0))
  for (const r of valid) counts[index.get(String(r[a])) ?? 0][index.get(String(r[b])) ?? 0]++
  const names = labels.map(reportLabel)
  return {
    counts,
    n: valid.length,
    numeric,
    summary: table(
      [variables.map(reportLabel).join(' × '), ...names],
      counts.map((row, i) => [names[i], ...row]),
    ),
  }
}
export function mcnemarReport(
  rows: DataRow[],
  { variables }: { variables: string[] },
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { counts, n, summary } = pairedCategories(rows, variables, 2)
  const b = counts[0][1],
    c = counts[1][0]
  const test = mcnemar(b, c)
  return [
    '## McNemar 配对检验',
    sampleSize(n, rows.length) + '行与列使用相同的类别顺序。',
    summary,
    test
      ? `不一致对共 ${b + c} 对。连续性校正 χ²(1) = ${stat(test.chi)}，p = ${probability(test.p)}。双侧精确二项检验 p = ${probability(test.exact)}。`
      : '没有不一致对，无法估计差异检验。',
  ].join('\n\n')
}
