import type { DataRow } from '../../types'
import { tx } from '../locale'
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
    throw new Error(
      tx(
        'WLSMV 需要有序测量指标，只支持单组整行删除。多组请选 ML 或 MLR',
        'WLSMV requires ordinal indicators, one group and listwise deletion. For multiple groups, choose ML or MLR.',
      ),
    )
  if (!Number.isInteger(B) || B < 0 || B > 10000 || (B > 0 && B < 100))
    throw new Error(
      tx(
        'Bootstrap 次数请填 0 或 100 至 10000 的整数',
        'Use 0 or a whole number from 100 to 10,000 for bootstrap samples.',
      ),
    )
  if (B && estimator !== 'ML')
    throw new Error(
      tx(
        '重抽样请使用 ML 估计，其他估计方法请将次数设为 0',
        'Choose ML for bootstrapping or set the sample count to 0.',
      ),
    )
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error(
      tx('随机种子须为 0 至 2147483647 的整数', 'Enter an integer seed from 0 to 2147483647'),
    )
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
    throw new Error(
      tx(
        '重抽样模型过大，请减少抽样次数、变量或组别',
        'Reduce the number of bootstrap samples, variables or groups.',
      ),
    )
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
    ? tx('仅指定的残差配对允许相关。', 'Only the specified residual pairs may correlate. ')
    : latent || options.equations.length > 1
      ? tx('残差互不相关。', 'Residuals are uncorrelated. ')
      : ''
  const parts = [
    latent
      ? tx(
          '## 潜变量结构方程模型（SEM）',
          '## Structural equation model (SEM) with latent variables',
        )
      : tx('## 观测变量路径分析', '## Path analysis with observed variables'),
    tx(
      '采用 {0} 估计{1}，{2}。纳入 {3} 条{4}。{5}',
      'Estimator: {0}{1}. {2}. Included {3} cases{4}.{5}',
      estimator,
      estimator === 'ML'
        ? ''
        : tx('（校正 χ² 与缩放拟合指标）', ' (corrected χ² and scaled fit indices)'),
      missing === 'fiml'
        ? tx('全信息极大似然法（FIML）', 'Full information maximum likelihood (FIML)')
        : tx('整行删除', 'Listwise deletion'),
      count,
      count < rows.length ? tx('，排除 {0} 条', ', excluded {0}', rows.length - count) : '',
      group ? tx('按 {0} 分组。', ' Grouped by {0}.', reportLabel(group)) : '',
    ),
    group
      ? tx('{0}。', '{0}.', labels.map((label, i) => label + ' n = ' + n[i]).join(tx('，', ', ')))
      : '',
    (params.covariances.length > residualPairs
      ? tx('外生变量允许相关。', 'Exogenous variables may correlate. ')
      : '') +
      residuals +
      (latent ? tx('每个因子首个载荷固定为 1。', 'Each first loading is fixed to 1. ') : '') +
      (ordinal
        ? tx(
            '因子指标按有序题估计，其余观测变量按连续变量处理。',
            'Factor indicators are ordinal. Other observed variables are continuous.',
          )
        : ''),
    group && latent
      ? tx(
          '各组载荷设为相等，截距与路径自由估计。',
          'Loadings are equal across groups. Intercepts and paths are free.',
        )
      : '',
    tx('### 拟合指标', '### Model fit'),
    table(metrics.headers, [metrics.values(result.fit)]),
    result.fit[1] === 0
      ? tx('> 模型恰好识别（df = 0）。', '> The model is just identified (df = 0).')
      : '',
    tx('### 直接路径', '### Direct paths'),
    parameters(
      [tx('路径', 'Path'), ...headers, tx('标准化 β', 'Standardized β')],
      result.paths.map(([g, i, ...r]) => [g, paths[i - 1], ...inference(r), stat(r[6])]),
    ),
  ]
  if (result.effects.length)
    parts.push(
      tx('### 间接效应和总效应', '### Indirect and total effects'),
      tx(
        '区间按非标准化系数的联合协方差和 Delta 法估计。',
        'Intervals use the delta method and joint covariance of unstandardized coefficients.',
      ),
      parameters(
        [tx('效应与路径', 'Effect and path'), ...headers, tx('标准化', 'Standardize')],
        result.effects.map(([g, i, ...r]) => [g, products[i - 1], ...inference(r), stat(r[6])]),
      ),
    )
  if (result.boot) {
    const used = result.boot.used
    const allNames = [...paths, ...products]
    parts.push(
      tx('### Bootstrap 百分位区间', '### Percentile bootstrap intervals'),
      tx(
        '{0}整行有放回抽样，随机种子 {1}，有效 {2} / {3} 次。{4}',
        'Rows sampled with replacement{0}. Seed: {1}. Valid samples: {2} / {3}.{4}',
        group ? tx('组内', ' within groups') : '',
        seed,
        used,
        B,
        used < B
          ? tx('已剔除未收敛和不恰当解。', ' Nonconvergent and inadmissible fits were excluded.')
          : '',
      ),
      result.boot.rows.length
        ? parameters(
            [tx('效应与路径', 'Effect and path'), 'Boot SE', '95% CI'],
            result.boot.rows.map(([g, i, se, l, h]) => [
              g,
              allNames[i - 1],
              coefficient(se),
              interval(l, h),
            ]),
          )
        : tx(
            '有效重抽样不足 90%，已省略区间。',
            'Intervals omitted because fewer than 90% of bootstrap samples were valid.',
          ),
    )
  }
  if (group) {
    const [delta, d, q] = result.lrt
    const adjusted = adjust(
      result.diff.map((r) => r[5]),
      'holm',
    )
    parts.push(
      tx('### 组间路径差异', '### Path differences between groups'),
      Number.isFinite(q)
        ? tx(
            '将全部回归路径约束为跨组相等，与自由路径模型比较，差异 χ²({0}) = {1}，p = {2}。',
            'Equal vs. freely estimated regression paths across groups: Δχ²({0}) = {1}, p = {2}.',
            d,
            stat(delta),
            probability(q),
          )
        : tx(
            '全路径约束模型无法可靠比较，已省略联合检验。',
            'The constrained model gave an unstable comparison. The joint test is omitted.',
          ),
      tx(
        '表中为各组减去 {0} 的非标准化系数差，按联合协方差进行 Wald 检验。Holm 校正覆盖所有列出的路径差异，区间为逐项 95% CI。',
        'Wald tests use the joint covariance of unstandardized path differences relative to {0}. Holm adjustment covers all path comparisons. Each 95% CI is unadjusted.',
        labels[0],
      ),
      parameters(
        [tx('路径', 'Path'), 'ΔB', 'SE', 'z', 'p', '95% CI', 'Holm p'],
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
      key === 'loadings'
        ? tx('### 测量模型载荷', '### Measurement model loadings')
        : tx('### 协方差与残差协方差', '### Covariances and residual covariances'),
      parameters(
        [
          tx('变量 A', 'Variable A'),
          tx('变量 B', 'Variable B'),
          'B',
          'SE',
          'z',
          'p',
          tx('标准化', 'Standardize'),
        ],
        result[key].map(([g, a, b, est, se, z, q, s]) => [
          g,
          vars[a - 1],
          vars[b - 1],
          coefficient(est),
          se === 0 ? tx('固定', 'Fixed') : coefficient(se),
          stat(z),
          probability(q),
          stat(s),
        ]),
      ),
    )
  }
  parts.push(
    tx('### 解释量', '### Explained variance'),
    parameters(
      [tx('变量', 'Variable'), 'R²'],
      result.r2.map(([g, i, v]) => [g, vars[i - 1], stat(v)]),
    ),
  )
  return parts.filter(Boolean).join('\n\n')
}
