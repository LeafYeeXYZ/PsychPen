import type { DataRow } from '../../types'
import { extractionKeys, extractionLabels, rotationKeys, rotationLabels } from './analysisOptions'
import { probability, sampleSize, stat, table, type ReportChart } from './analysisResult'
import { numericColumns, uniqueVariables } from './groups'
import script from './r/efa.R?raw'
import { runR } from './r/runtime'
import { reportLabel } from './reportLabel'

export type EfaOptions = {
  variables: string[]
  ordinal: boolean
  factors?: number
  compare?: number[]
  extraction: (typeof extractionKeys)[number]
  rotation: (typeof rotationKeys)[number]
  iterations: number
  seed: number
}

export function possibleFactors(p: number) {
  // 公因素模型的自由度为 ((p−k)²−p−k)/2。
  return Array.from({ length: p }, (_, i) => i + 1).filter((k) => (p - k) ** 2 >= p + k)
}

export async function efaReport(
  rows: DataRow[],
  { variables, ordinal, factors, compare = [], extraction, rotation, iterations, seed }: EfaOptions,
  signal: AbortSignal,
) {
  const p = variables.length
  uniqueVariables(variables)
  if (p < 3) throw new Error('探索性因素分析至少需要三个题目')
  const allowed = possibleFactors(p)
  const requested = factors ?? 0
  if (
    (requested !== 0 && !allowed.includes(requested)) ||
    compare.some((k) => !allowed.includes(k))
  )
    throw new Error(`${p} 个题目最多允许 ${allowed.at(-1)} 个因子，请检查模型自由度`)
  if (!Number.isInteger(iterations) || iterations < 10 || iterations > 1000)
    throw new Error('平行分析次数应在 10 至 1000 之间')
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error('随机种子须为 0 至 2147483647 的整数')
  const columns = numericColumns(rows, variables)
  const n = columns[0].length
  if (n <= p) throw new Error('完整样本量须大于题目数')
  columns.forEach((column, i) => {
    const levels = new Set(column).size
    if (levels < 2) throw new Error(`题目 ${variables[i]} 没有变异`)
    if (ordinal && levels > 8)
      throw new Error(`有序题 ${variables[i]} 超过 8 个水平，请检查题目或选择连续模式`)
  })
  const result = await runR(
    {
      dependency: 'psych',
      script,
      columns,
      params: {
        ordinal,
        requested,
        compare: compare.length ? compare : [0],
        extraction,
        rotation,
        iterations,
        seed,
      },
      failure: 'EFA 拟合失败，请检查相关矩阵、各题频数、样本量和提取的因子数',
    },
    signal,
  )
  if (result.has('error')) throw new Error('相关矩阵非正定，请检查重复题、线性相关或稀疏的有序类别')
  const [kmo, chi, df, pValue, suggested, k] = result.row('summary')
  const names = variables.map(reportLabel)
  const labels = Array.from({ length: k }, (_, i) => 'F' + (i + 1))
  const spectrum = result.matrix('spectrum')
  const items = result.matrix('items')
  const structure = result.matrix('structure')
  const phi = result.matrix('phi')
  const oblique = k > 1 && rotation !== 'varimax' && rotation !== 'none'
  const parts = [
    '## 探索性因素分析（EFA）',
    `${sampleSize(n, rows.length)}共 ${p} 题，使用 webR · psych，${ordinal ? '多分相关' : 'Pearson 相关'}矩阵，${extractionLabels[extraction]}，${rotationLabels[k === 1 ? 'none' : rotation]}。`,
    `KMO = ${stat(kmo)}。Bartlett 球形检验 χ²(${df}) = ${stat(chi)}，p = ${probability(pValue)}。`,
    ...(ordinal
      ? [
          '> 有序题按数值顺序编码。基于多分相关的拟合指标与球形检验仅供参考，此处未采用 WLSMV 校正。',
        ]
      : []),
    '### 因子数与拟合比较',
    `平行分析建议 ${suggested} 个因子，特征值大于 1 的成分有 ${spectrum.filter(([v]) => v > 1).length} 个。${requested ? '按指定值' : '按平行分析和模型自由度'}提取 ${k} 个因子。`,
    ...(!requested && suggested !== k
      ? ['> 建议数超出可拟合范围。当前载荷仅供探索，请结合理论重新指定因子数。']
      : []),
    table(
      ['因子数', 'χ²', 'df', 'p', 'RMSEA', 'CFI', 'TLI', 'RMSR'],
      result
        .matrix('fit')
        .map(([count, x, d, pv, ...fit]) => [
          count,
          stat(x),
          Number.isFinite(d) ? d : '—',
          probability(pv),
          ...fit.map(stat),
        ]),
    ),
    '### 模式矩阵与共同度',
    'MSA 为逐题取样适切性，h² 为共同度，u² 为独特性。粗体标出绝对值 ≥ .40 的载荷。',
    table(
      ['题目', 'MSA', 'h²', 'u²', ...labels],
      items.map(([msa, h, u, ...loadings], i) => [
        names[i],
        stat(msa),
        stat(h),
        stat(u),
        ...loadings.map((v) => (Math.abs(v) >= 0.4 ? `<b>${stat(v)}</b>` : stat(v))),
      ]),
    ),
  ]
  if (items.some(([, h]) => h >= 1 || h < 0))
    parts.push('> 有共同度超出合理范围，请检查 Heywood 情形，尝试减少因子数或更换提取方法。')
  if (oblique)
    parts.push(
      '### 结构矩阵',
      table(
        ['题目', ...labels],
        structure.map((v, i) => [names[i], ...v.map(stat)]),
      ),
    )
  if (k > 1)
    parts.push(
      '### 因子相关',
      table(
        ['因子', ...labels],
        phi.map((v, i) => [labels[i], ...v.map(stat)]),
      ),
    )
  parts.push(
    '### 解释方差',
    table(
      ['因子', '方差贡献', '比例', '累计比例'],
      result.matrix('variance').map((v, i) => [labels[i], ...v.map(stat)]),
    ),
    ...(oblique
      ? ['斜交旋转允许因子相关。贡献按模式载荷与结构载荷的乘积求和，不能解释为各因子独立的贡献。']
      : []),
    '### 碎石图与平行分析',
    `随机种子 ${seed}。按相同样本量与题目数模拟 ${iterations} 次独立正态数据。将最小残差法的公因子特征值与模拟第 95 百分位比较，保留从第一项起连续超过阈值的因子。`,
    table(
      ['序号', '原相关矩阵', '公因子', '模拟 P95'],
      spectrum.map((v, i) => [i + 1, ...v.map(stat)]),
    ),
  )
  const chart: ReportChart = {
    title: '碎石图',
    x: '序号',
    y: '特征值',
    categories: spectrum.map((_, i) => String(i + 1)),
    series: ['原相关矩阵', '公因子', '模拟 P95'].map((name, i) => ({
      name,
      data: spectrum.map((v) => v[i]),
    })),
  }
  return { report: parts.join('\n\n'), chart }
}
