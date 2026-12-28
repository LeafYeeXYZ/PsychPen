import type { DataRow } from '../../types'
import { adjust } from './adjust'
import { coefficient, interval, stat, probability, table } from './analysisResult'
import { latentColumns } from './latentColumns'
import { fitColumns, parameterTable } from './latentReport'
import { reportLabel } from './reportLabel'
import { runLatent } from './runLatent'
import { structuralModel, type StructuralOptions } from './structuralModel'

const inference = ([b, se, z, p, l, h]: number[]) => [
  coefficient(b),
  coefficient(se),
  stat(z),
  probability(p),
  interval(l, h),
]
const headers = ['B', 'SE', 'z', 'p', '95% CI']
export async function structuralReport(
  rows: DataRow[],
  options: StructuralOptions,
  signal: AbortSignal,
) {
  const { estimator, missing, group, B = 0, seed = 2026 } = options
  const { observed, names, edges, effects, params } = structuralModel(options)
  const ordinal = estimator === 'WLSMV',
    latent = names.length > observed.length
  if (ordinal && (!latent || group || missing !== 'listwise'))
    throw new Error('WLSMV 需要有序测量指标，只支持单组整行删除。多组请选 ML 或 MLR')
  if (!Number.isInteger(B) || B < 0 || B > 10000 || (B > 0 && B < 100))
    throw new Error('Bootstrap 次数请填 0 或 100 至 10000 的整数')
  if (B && estimator !== 'ML') throw new Error('重抽样请使用 ML 估计，其他估计方法请将次数设为 0')
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error('随机种子须为 0 至 2147483647 的整数')
  const nItems = params.sizes.reduce((a, b) => a + b, 0)
  const { groups, labels: groupLabels } = latentColumns(
    rows,
    observed,
    group,
    missing === 'fiml',
    ordinal ? nItems : 0,
    false,
  )
  if ((names.length ** 2 + effects.length) * groups.length * B > 30_000_000)
    throw new Error('重抽样模型过大，请减少抽样次数、变量或组别')
  const result = await runLatent(
    {
      kind: 'sem',
      groups,
      estimator,
      fiml: missing === 'fiml',
      ...params,
      B,
      seed,
    },
    signal,
  )
  const n = result.n,
    count = n.reduce((s, v) => s + v, 0),
    labels = groupLabels.map(reportLabel)
  const vars = names.map(reportLabel)
  const paths = edges.map((e) => reportLabel(e.from) + ' → ' + reportLabel(e.to))
  const products = effects.map((e) => e.kind + ' · ' + e.nodes.map(reportLabel).join(' → '))
  const parameters = parameterTable(labels)
  const metrics = fitColumns(ordinal)
  const residualPairs = options.covariances?.length ?? 0
  const residuals = residualPairs
    ? '仅指定的残差配对允许相关。'
    : latent || options.equations.length > 1
      ? '残差互不相关。'
      : ''
  const parts = [
    latent ? '## 潜变量结构方程模型（SEM）' : '## 观测变量路径分析',
    `采用 ${estimator} 估计${estimator === 'ML' ? '' : '（校正 χ² 与缩放拟合指标）'}，${missing === 'fiml' ? '全信息极大似然法（FIML）' : '整行删除'}。纳入 ${count} 条${count < rows.length ? '，排除 ' + (rows.length - count) + ' 条' : ''}。${group ? '按 ' + reportLabel(group) + ' 分组。' : ''}`,
    group ? labels.map((label, i) => label + ' n = ' + n[i]).join('，') + '。' : '',
    (params.covariances.length > residualPairs ? '外生变量允许相关。' : '') +
      residuals +
      (latent ? '每个因子首个载荷固定为 1。' : '') +
      (ordinal ? '因子指标按有序题估计，其余观测变量按连续变量处理。' : ''),
    group && latent
      ? '多组结构模型约束载荷跨组相等，截距与路径自由估计。解释路径差异前，请在 CFA 中检验至少弱等价。'
      : '',
    '### 拟合指标',
    table(metrics.headers, [metrics.values(result.fit)]),
    result.fit[1] === 0 ? '> 模型恰好识别，整体拟合指标不能验证结构是否合理。' : '',
    '### 直接路径',
    parameters(
      ['路径', ...headers, '标准化 β'],
      result.paths.map(([g, i, ...r]) => [g, paths[i - 1], ...inference(r), stat(r[6])]),
    ),
  ]
  if (result.effects.length)
    parts.push(
      '### 间接效应和总效应',
      '区间按非标准化系数的联合协方差和 Delta 法估计。',
      parameters(
        ['效应与路径', ...headers, '标准化'],
        result.effects.map(([g, i, ...r]) => [g, products[i - 1], ...inference(r), stat(r[6])]),
      ),
    )
  if (result.boot) {
    const used = result.boot.used
    const allNames = [...paths, ...products]
    parts.push(
      '### Bootstrap 百分位区间',
      `${group ? '组内' : ''}整行有放回抽样，随机种子 ${seed}，有效 ${used} / ${B} 次。${used < B ? '已剔除未收敛和不恰当解。' : ''}`,
      result.boot.rows.length
        ? parameters(
            ['效应与路径', 'Boot SE', '95% CI'],
            result.boot.rows.map(([g, i, se, l, h]) => [
              g,
              allNames[i - 1],
              coefficient(se),
              interval(l, h),
            ]),
          )
        : '可用重抽样少于 90%，已省略区间。请检查模型稳定性。',
    )
  }
  if (group) {
    const [delta, d, q] = result.lrt
    const adjusted = adjust(
      result.diff.map((r) => r[5]),
      'holm',
    )
    parts.push(
      '### 组间路径差异',
      Number.isFinite(q)
        ? `将全部回归路径约束为跨组相等，与自由路径模型比较，差异 χ²(${d}) = ${stat(delta)}，p = ${probability(q)}。`
        : '全路径约束模型无法可靠比较，已省略联合检验。',
      `表中为各组减去 ${labels[0]} 的非标准化系数差，按联合协方差进行 Wald 检验。Holm 校正覆盖所有列出的路径差异，区间为逐项 95% CI。`,
      parameters(
        ['路径', 'ΔB', 'SE', 'z', 'p', '95% CI', 'Holm p'],
        result.diff.map(([g, i, ...r], index) => [
          g,
          paths[i - 1],
          ...inference(r),
          probability(adjusted[index]),
        ]),
      ),
    )
  }
  for (const key of ['loadings', 'covariances'] as const) {
    if (!result[key].length) continue
    parts.push(
      key === 'loadings' ? '### 测量模型载荷' : '### 协方差与残差协方差',
      parameters(
        ['变量 A', '变量 B', 'B', 'SE', 'z', 'p', '标准化'],
        result[key].map(([g, a, b, est, se, z, q, s]) => [
          g,
          vars[a - 1],
          vars[b - 1],
          coefficient(est),
          se === 0 ? '固定' : coefficient(se),
          stat(z),
          probability(q),
          stat(s),
        ]),
      ),
    )
  }
  parts.push(
    '### 解释量',
    parameters(
      ['变量', 'R²'],
      result.r2.map(([g, i, v]) => [g, vars[i - 1], stat(v)]),
    ),
    '模型拟合结果本身无法确定因果方向。',
  )
  return parts.filter(Boolean).join('\n\n')
}
