import type { DataRow } from '../../types'
import { cfaEstimators, invarianceLevels } from './analysisOptions'
import { coefficient, interval, probability, stat, table } from './analysisResult'
import { encodeGroups, uniqueVariables } from './groups'
import script from './r/cfa.R?raw'
import fitMeasures from './r/fitMeasures.R?raw'
import { runR } from './r/runtime'
import { reportLabel } from './reportLabel'

export type CfaOptions = {
  factors: { name: string; items: string[] }[]
  estimator: (typeof cfaEstimators)[number]
  missing: 'listwise' | 'fiml'
  compare?: boolean
  group?: string
  invariance?: (typeof invarianceLevels)[number]
}

function fitRow(
  label: string,
  [status, chi, df, p, cfi, tli, rmsea, low, high, srmr, aic, bic]: number[],
) {
  return [
    label,
    ['拟合失败', '需检查', '收敛'][status],
    stat(chi),
    Number.isFinite(df) ? df : '—',
    probability(p),
    stat(cfi),
    stat(tli),
    stat(rmsea),
    interval(low, high),
    stat(srmr),
    stat(aic),
    stat(bic),
  ]
}

export async function cfaReport(
  rows: DataRow[],
  { factors, estimator, missing, compare = false, group, invariance = 'strict' }: CfaOptions,
  signal: AbortSignal,
) {
  const ordinal = estimator === 'WLSMV'
  if (ordinal && missing === 'fiml') throw new Error('WLSMV 仅支持整行删除，请更改缺失处理方式')
  const minimum = factors.length === 1 ? 3 : 2
  if (
    !factors.length ||
    factors.some((f) => !f?.name?.trim() || !f.items || f.items.length < minimum)
  )
    throw new Error(`请填写因子名称，并为每个因子分配至少 ${minimum} 道题`)
  const labels = factors.map((f) => f.name.trim())
  if (new Set(labels).size !== labels.length) throw new Error('因子名称不能重复')
  const items = factors.flatMap((f) => f.items)
  uniqueVariables(group ? [...items, group] : items)
  const valid = rows.filter(
    (r) =>
      (!group || r[group] !== undefined) &&
      (missing === 'fiml'
        ? items.some((key) => Number.isFinite(r[key]))
        : items.every((key) => Number.isFinite(r[key]))),
  )
  const groups = group
    ? encodeGroups(valid, group, 20)
    : { labels: ['全样本'], codes: valid.map(() => 0) }
  const codes = groups.codes
  const columns = items.map((key) =>
    valid.map((row) => (Number.isFinite(row[key]) ? Number(row[key]) : NaN)),
  )
  const levels = columns.map((col) => new Set(col.filter(Number.isFinite)).size)
  groups.labels.forEach((name, g) => {
    const indices = codes.flatMap((v, i) => (v === g ? [i] : []))
    if (indices.length <= items.length) throw new Error(`${name} 的有效样本量须大于题目数`)
    columns.forEach((column, j) => {
      const size = new Set(indices.map((i) => column[i]).filter(Number.isFinite)).size
      if (size < 2) throw new Error(`${name} 中的 ${items[j]} 缺少变异`)
      if (ordinal && size > 8)
        throw new Error(`有序题 ${items[j]} 超过 8 个水平，请检查题目或改用 ML / MLR`)
      if (ordinal && size !== levels[j])
        throw new Error(`${items[j]} 的类别在各组中不一致，请检查空类别`)
    })
  })
  if (group) columns.push(codes.map((v) => v + 1))
  const orderedGroups = Boolean(ordinal && group)
  const binary = orderedGroups && levels.includes(2)
  const last = group ? invarianceLevels.indexOf(invariance) : 0
  if (binary && last === 1)
    throw new Error('含二分类题时需联合约束阈值、载荷和截距，请选强等价或严格等价')
  // 三分类题只有两个阈值，仅能识别题目的位置与尺度，不单独进行阈值检验。
  const steps = orderedGroups
    ? [
        ...(!binary && last >= 1 && levels.some((n) => n > 3) ? [1] : []),
        ...(!binary && last >= 1 ? [2] : []),
        ...(last >= 2 ? [3] : []),
        ...(last >= 3 ? [4] : []),
      ]
    : Array.from({ length: last }, (_, i) => i + 1)
  const result = await runR(
    {
      script: fitMeasures + '\n' + script,
      columns,
      dependency: orderedGroups ? 'semTools' : 'lavaan',
      params: {
        estimator,
        missingMethod: missing,
        compare,
        groupCount: groups.labels.length,
        sizes: factors.map((f) => f.items.length),
        steps: steps.length ? steps : [0],
      },
      failure: 'CFA 拟合失败，请核对测量模型、各组样本量、题目变异和缺失模式',
    },
    signal,
  )
  if (result.has('error')) throw new Error('CFA 未收敛，请检查模型识别、题目相关和有效样本量')
  const n = result.row('n')
  const used = n.reduce((a, b) => a + b, 0)
  const groupNames = groups.labels.map(reportLabel)
  const names = labels.map(reportLabel)
  const levelsText = [
    '形态等价',
    ...(orderedGroups ? ['阈值等价'] : []),
    '弱等价（载荷）',
    ordinal ? '强等价（阈值、载荷、截距）' : '强等价（载荷、截距）',
    '严格等价（再约束残差）',
  ]
  const fit = result.row('fit')
  const fits = [fitRow(group ? levelsText[0] : '指定模型', fit)]
  const differences: (number | string)[][] = []
  if (result.has('single')) fits.push(fitRow('单因子竞争模型', result.row('single')))
  let previous = fit
  for (const i of steps) {
    if (!result.has('step' + i)) break
    const current = result.row('step' + i)
    fits.push(fitRow(levelsText[i], current))
    const [delta, df, p] = result.has('diff' + i) ? result.row('diff' + i) : [NaN, NaN, NaN]
    differences.push([
      levelsText[i],
      stat(delta),
      Number.isFinite(df) ? df : '—',
      probability(p),
      stat(current[4] - previous[4]),
      stat(current[6] - previous[6]),
      stat(current[9] - previous[9]),
    ])
    previous = current
  }
  const parts = [
    '## 验证性因素分析（CFA）',
    `webR · lavaan，${estimator}${estimator === 'ML' ? '' : '（报告校正后的 χ² 和 scaled 拟合指标）'}。${missing === 'fiml' ? '全信息极大似然法（FIML）' : '整行删除'}，使用 ${used} 条记录，排除 ${rows.length - used} 条。${group ? `按“${reportLabel(group)}”分组。` : ''}`,
    groupNames.map((name, i) => `${name} n = ${n[i]}`).join('，') + '。',
    orderedGroups
      ? '多组有序题采用 semTools 的 Wu & Estabrook (2016) 识别法、theta 参数化和潜变量方差定标。' +
        (binary
          ? '含二分类题，阈值、载荷和截距需一起约束，不单独检验弱等价。'
          : '先约束阈值，再约束载荷和截距。仅有三分类题时，阈值等价不单独检验。')
      : '各因子的第一个指标载荷固定为 1。题目只归属一个因子，因子间允许相关，残差互不相关。',
    '### 拟合指标',
    table(
      ['模型', '状态', 'χ²', 'df', 'p', 'CFI', 'TLI', 'RMSEA', '90% CI', 'SRMR', 'AIC', 'BIC'],
      fits,
    ),
  ]
  if (fits.some((v) => v[1] !== '收敛'))
    parts.push(
      '> 部分模型未能拟合或存在不恰当解。请检查负方差、因子相关和模型识别，避免依据异常模型做出结论。',
    )
  if (fit[2] === 0) parts.push('> 指定模型恰好识别，自由度为零，不能用整体拟合指标评价结构。')
  if (differences.length)
    parts.push(
      '### 测量等价性',
      '每一层与前一层比较。拟合指标变化量为本层减前一层，差异检验使用 lavaan 的嵌套模型检验。请结合 ΔCFI、ΔRMSEA 和 ΔSRMR 解读。',
      table(['约束层级', '差异 χ²', 'Δdf', 'p', 'ΔCFI', 'ΔRMSEA', 'ΔSRMR'], differences),
    )
  parts.push(
    `### ${group ? '形态等价模型' : '指定模型'}的因子载荷`,
    table(
      ['组别', '因子', '题目', 'B', 'SE', 'z', 'p', '标准化载荷', 'R²'],
      result
        .matrix('loadings')
        .map(([g, f, item, b, se, z, p, standard]) => [
          groupNames[g - 1],
          names[f - 1],
          reportLabel(items[item - 1]),
          coefficient(b),
          se === 0 ? '固定' : coefficient(se),
          stat(z),
          probability(p),
          stat(standard),
          stat(standard ** 2),
        ]),
    ),
  )
  if (result.has('quality')) {
    const quality = result.matrix('quality')
    parts.push(
      '### 组合信度与平均方差提取量',
      '按完全标准化载荷 λ 计算。CR = (Σλ)² / [(Σλ)² + Σ(1 − λ²)]，AVE 为 λ² 的平均数。' +
        (ordinal ? '有序题针对潜在连续反应，不等同于原始等级总分的信度。' : ''),
      table(
        ['组别', '因子', '组合信度 CR', 'AVE', '√AVE'],
        quality.map(([g, f, cr, ave]) => [
          groupNames[g - 1],
          names[f - 1],
          stat(cr),
          stat(ave),
          stat(Math.sqrt(ave)),
        ]),
      ),
    )
    if (quality.some((row) => row[4] === 1))
      parts.push('存在负载荷，解读等权组合信度前请核对反向计分与因子方向。')
  }
  if (result.has('htmt'))
    parts.push(
      '### 区分效度 · HTMT',
      '按题间相关的绝对值计算。跨因子相关的算术均值除以两因子各自内部相关均值的几何平均数。' +
        (ordinal
          ? '有序题使用潜在连续反应相关。'
          : missing === 'fiml'
            ? '采用 FIML 的无约束样本协方差估计。'
            : ''),
      table(
        ['组别', '因子 A', '因子 B', 'HTMT'],
        result
          .matrix('htmt')
          .map(([g, a, b, r]) => [groupNames[g - 1], names[a - 1], names[b - 1], stat(r)]),
      ),
    )
  if (result.has('means'))
    parts.push(
      '### 强等价模型的潜均值比较',
      `以 ${groupNames[0]} 的潜均值为 0，报告各组减去参照组的非标准化差值。只有强等价假设得到支持时才能解释。Holm 校正覆盖表内全部比较，区间为逐项 95% CI。`,
      table(
        ['组别', '因子', '潜均值差', 'SE', 'z', 'p', 'Holm p', '95% CI'],
        result
          .matrix('means')
          .map(([g, f, b, se, z, p, l, h, q]) => [
            groupNames[g - 1],
            names[f - 1],
            coefficient(b),
            coefficient(se),
            stat(z),
            probability(p),
            probability(q),
            interval(l, h),
          ]),
      ),
    )
  else if (group && (invariance === 'strict' || invariance === 'scalar'))
    parts.push('强等价模型未能可靠估计潜均值差，已省略比较。')
  if (result.has('correlations'))
    parts.push(
      '### 因子相关',
      table(
        ['组别', '因子 A', '因子 B', 'r'],
        result
          .matrix('correlations')
          .map(([g, a, b, r]) => [groupNames[g - 1], names[a - 1], names[b - 1], stat(r)]),
      ),
    )
  return parts.join('\n\n')
}
