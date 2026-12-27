import type { DataRow } from '../../types'
import { coefficient, interval, stat, probability, table } from './analysisResult'
import { encodeGroups } from './groups'
import fitMeasures from './r/fitMeasures.R?raw'
import { runR } from './r/runtime'
import script from './r/structural.R?raw'
import { reportLabel } from './reportLabel'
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
  const valid = rows.filter(
    (r) =>
      (!group || r[group] !== undefined) &&
      (missing === 'fiml'
        ? observed.some((key) => Number.isFinite(r[key]))
        : observed.every((key) => Number.isFinite(r[key]))),
  )
  const groups = group
    ? encodeGroups(valid, group, 12)
    : { labels: ['全样本'], codes: valid.map(() => 0) }
  const columns = observed.map((name) =>
    valid.map((row) => (Number.isFinite(row[name]) ? Number(row[name]) : NaN)),
  )
  const groupCount = groups.labels.length
  const nItems = params.sizes.reduce((a, b) => a + b, 0)
  if ((names.length ** 2 + effects.length) * groupCount * B > 30_000_000)
    throw new Error('重抽样模型过大，请减少抽样次数、变量或组别')
  groups.labels.forEach((label, i) => {
    const ids = groups.codes.flatMap((v, j) => (v === i ? [j] : []))
    if (ids.length <= observed.length) throw new Error(label + ' 的有效样本量须大于观测变量数')
    columns.forEach((column, j) => {
      const size = new Set(ids.map((k) => column[k]).filter(Number.isFinite)).size
      if (size < 2)
        throw new Error(`${label} 中的 ${observed[j]} 缺少有效数值或变异，请检查方程和列名`)
      if (ordinal && j < nItems && size > 8)
        throw new Error('有序测量指标超过 8 个等级，请核对量尺或选择连续估计')
    })
  })
  if (group) columns.push(groups.codes.map((c) => c + 1))
  const result = await runR(
    {
      script: fitMeasures + '\n' + script,
      columns,
      dependency: 'lavaan',
      params: { ...params, estimator, missingMethod: missing, groupCount, B, seed },
      failure: '结构模型估计失败，请核对模型识别、变量共线性、样本量及缺失模式',
    },
    signal,
  )
  if (result.has('error'))
    throw new Error(
      [
        '',
        '结构模型未收敛，请核对路径和样本量',
        '结构模型出现不恰当解，请检查负方差、强相关和模型设定',
        '参数协方差或自由度异常，可能无法识别模型，请核查指标数与残差相关',
      ][result.row('error')[0]],
    )
  const n = result.row('n'),
    count = n.reduce((s, v) => s + v, 0),
    labels = groups.labels.map(reportLabel)
  const vars = names.map(reportLabel)
  const paths = edges.map((e) => reportLabel(e.from) + ' → ' + reportLabel(e.to))
  const products = effects.map((e) => e.kind + ' · ' + e.nodes.map(reportLabel).join(' → '))
  const [chi, df, p, cfi, tli, rmsea, lo, hi, srmr, aic, bic] = result.row('fit')
  const parts = [
    latent ? '## 潜变量结构方程模型（SEM）' : '## 观测变量路径分析',
    `webR · lavaan，${estimator}${estimator === 'ML' ? '' : '（校正 χ² 与 scaled 指标）'}，${missing === 'fiml' ? '全信息极大似然法（FIML）' : '整行删除'}。纳入 ${count} 条，排除 ${rows.length - count} 条。${group ? '按 ' + reportLabel(group) + ' 分组。' : ''}`,
    labels.map((label, i) => label + ' n = ' + n[i]).join('，') + '。',
    '外生变量允许相关，内生变量和指标的残差仅按指定配对相关。' +
      (latent ? '每个因子首个载荷固定为 1。' : '') +
      (ordinal ? '因子指标按有序题估计，其余观测变量按连续变量处理。' : ''),
    group && latent
      ? '多组结构模型约束载荷跨组相等，截距与路径自由估计。解释路径差异前，请在 CFA 中检验至少弱等价。'
      : '',
    '### 拟合指标',
    table(
      ['χ²', 'df', 'p', 'CFI', 'TLI', 'RMSEA', '90% CI', 'SRMR', 'AIC', 'BIC'],
      [
        [
          stat(chi),
          df,
          probability(p),
          stat(cfi),
          stat(tli),
          stat(rmsea),
          interval(lo, hi),
          stat(srmr),
          stat(aic),
          stat(bic),
        ],
      ],
    ),
    df === 0 ? '> 模型恰好识别，整体拟合指标不能验证结构是否合理。' : '',
    '### 直接路径',
    table(
      ['组别', '路径', ...headers, '标准化 β'],
      result
        .matrix('paths')
        .map(([g, i, ...r]) => [labels[g - 1], paths[i - 1], ...inference(r), stat(r[6])]),
    ),
  ]
  if (result.has('effects'))
    parts.push(
      '### 间接效应和总效应',
      '分解所有含中介的有向路径。区间按非标准化系数的联合协方差和 Delta 法估计。有多条间接路径时另列合计，有直接路径时另列总效应。',
      table(
        ['组别', '效应与路径', ...headers, '标准化'],
        result
          .matrix('effects')
          .map(([g, i, ...r]) => [labels[g - 1], products[i - 1], ...inference(r), stat(r[6])]),
      ),
    )
  if (B) {
    const used = result.row('used')[0]
    const allNames = [...paths, ...products]
    parts.push(
      '### Bootstrap 百分位区间',
      `按组内整行有放回抽样，随机种子 ${seed}，有效 ${used} / ${B} 次。剔除未收敛和不恰当解。`,
      result.has('bootstrap')
        ? table(
            ['组别', '效应与路径', 'Boot SE', '95% CI'],
            result
              .matrix('bootstrap')
              .map(([g, i, se, l, h]) => [
                labels[g - 1],
                allNames[i - 1],
                coefficient(se),
                interval(l, h),
              ]),
          )
        : '可用重抽样少于 90%，已省略区间。请检查模型稳定性。',
    )
  }
  if (group) {
    const [delta, d, q] = result.row('lrt')
    parts.push(
      '### 组间路径差异',
      Number.isFinite(q)
        ? `将全部回归路径约束为跨组相等，与自由路径模型比较，差异 χ²(${d}) = ${stat(delta)}，p = ${probability(q)}。`
        : '全路径约束模型无法可靠比较，已省略联合检验。',
      `表中为各组减去 ${labels[0]} 的非标准化系数差，按联合协方差进行 Wald 检验。Holm 校正覆盖所有列出的路径差异，区间为逐项 95% CI。`,
      table(
        ['组别', '路径', 'ΔB', 'SE', 'z', 'p', '95% CI', 'Holm p'],
        result
          .matrix('diff')
          .map(([g, i, ...r]) => [labels[g - 1], paths[i - 1], ...inference(r), probability(r[6])]),
      ),
    )
  }
  for (const key of ['loadings', 'covariances']) {
    if (!result.has(key)) continue
    parts.push(
      key === 'loadings' ? '### 测量模型载荷' : '### 协方差与残差协方差',
      table(
        ['组别', '变量 A', '变量 B', 'B', 'SE', 'z', 'p', '标准化'],
        result
          .matrix(key)
          .map(([g, a, b, est, se, z, q, s]) => [
            labels[g - 1],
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
    table(
      ['组别', '变量', 'R²'],
      result.matrix('r2').map(([g, i, v]) => [labels[g - 1], vars[i - 1], stat(v)]),
    ),
    '估计结果依赖于指定的路径、定标与误差假设。拟合指标和间接效应本身无法确定因果方向。',
  )
  return parts.filter(Boolean).join('\n\n')
}
