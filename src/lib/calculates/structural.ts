import { type SemResult, type StructuralOptions, prepareSem } from 'psychpen/sem'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { inlineP } from '../utils'
import { adjust } from './adjust'
import { stat } from './analysisResult'
import { fitColumns, justIdentified, parameterTable, type ModelTable } from './latentReport'
import { reportLabel } from './reportLabel'
import { runLatent } from './runLatent'

const inference = ([b, se, z, p, l, h]: number[]) => [
  pub.estimate(b),
  pub.estimate(se),
  pub.value(z),
  pub.probability(p),
  pub.bounds(l, h),
]
const headers = ['B', 'SE', 'z', 'p', '95% CI']
function pathComparisons(
  table: ModelTable,
  result: SemResult,
  estimator: StructuralOptions['estimator'],
  paths: string[],
  labels: string[],
  constrained: boolean,
) {
  const [delta, df, p] = result.lrt
  const correction =
    estimator === 'MLR' ? 'Satorra–Bentler (2001)' : estimator === 'WLSMV' ? 'Satorra (2000)' : ''
  const parts = [
    constrained
      ? tx('### 路径相等约束检验', '### Path equality tests')
      : tx('### 组间路径差异', '### Path differences between groups'),
    Number.isFinite(p)
      ? tx(
          '{0}与路径自由估计模型相比，{1}差异 χ²({2}) = {3}，{4}。',
          '{0} vs. freely estimated paths. {1}Δχ²({2}) = {3}, {4}.',
          constrained
            ? tx('指定约束模型', 'Specified constraints')
            : tx('全部路径跨组相等模型', 'All paths equal across groups'),
          correction ? tx('{0} 校正后', '{0} adjusted ', correction) : '',
          df,
          stat(delta),
          inlineP(p),
        )
      : tx(
          '约束模型无法可靠比较，已省略卡方差异检验。',
          'The chi-square difference test was unavailable for this constrained model.',
        ),
  ]
  if (constrained && !result.pathTests.length)
    parts.push(
      tx(
        '自由路径模型未得到恰当解，无法检验路径差异。',
        'The free path model did not yield a proper solution. Path difference tests are unavailable.',
      ),
    )
  if (result.pathTests.length) {
    const name = (g: number, i: number) =>
      (labels.length > 1 ? labels[g - 1] + ' · ' : '') + paths[i - 1]
    parts.push(
      tx(
        '各约束分别用自由路径模型做 Wald 检验。非标准化系数差为左侧减右侧，<i>p</i> 值和区间均未作多重比较校正。',
        'Each Wald test uses the free path model. Differences subtract the right coefficient from the left in original units. <i>p</i> values and intervals are unadjusted.',
      ),
      table(
        tx('路径相等约束检验', 'Path equality tests'),
        [tx('约束', 'Constraint'), 'Wald χ²', 'df', 'p'],
        result.pathTests.map((test, k) => [
          k + 1,
          pub.value(test.chiSquare),
          test.df,
          pub.probability(test.p),
        ]),
      ),
      table(
        tx('路径差', 'Path contrasts'),
        [tx('约束', 'Constraint'), tx('路径差', 'Path difference'), 'ΔB', 'SE', 'z', 'p', '95% CI'],
        result.pathTests.flatMap(({ differences }, k) =>
          differences.map(([g, i, h, j, ...r]) => [
            k + 1,
            name(g, i) + ' − ' + name(h, j),
            ...inference(r),
          ]),
        ),
      ),
    )
  }
  if (result.diff.length) {
    const adjusted = adjust(
      result.diff.map((r) => r[5]),
      'holm',
    )
    parts.push(
      constrained ? tx('#### 组间路径差异', '#### Path differences between groups') : '',
      tx(
        '自由路径模型中各组减去 {0} 的非标准化系数差，按联合协方差进行 Wald 检验。Holm 校正覆盖下表全部比较，区间为逐项 95% CI。',
        'Wald tests use each group’s unstandardized coefficient minus that of {0}, with joint covariance from the free path model. Holm adjustment covers this table. Each 95% CI is unadjusted.',
        reportLabel(labels[0]),
      ),
      parameterTable(table, labels)(
        tx('组间路径差异', 'Path differences between groups'),
        [tx('路径', 'Path'), 'ΔB', 'SE', 'z', 'p', '95% CI', 'Holm p'],
        result.diff.map(([g, i, ...r], index) => [
          g,
          paths[i - 1],
          ...inference(r),
          pub.probability(adjusted[index]),
        ]),
      ),
    )
  }
  return parts
}

function standardized(rows: number[][], uncertainty: number[][], terms: string[]) {
  return rows.map(([g, i, ...r], index): [number, ...pub.Cell[]] => {
    const [se, low, high] = uncertainty[index]
    return [g, terms[i - 1], pub.estimate(r[6]), pub.estimate(se), pub.bounds(low, high)]
  })
}

export async function structuralReport(
  rows: DataRow[],
  options: StructuralOptions,
  signal: AbortSignal,
) {
  const { estimator, missing, group, orderedOutcomes = [], B = 0, seed = 2026 } = options
  const {
    input,
    names,
    edges,
    effects,
    ordinal,
    latent,
    groupLabels: labels,
  } = prepareSem(rows, options)
  const result = await runLatent(input, signal)
  const n = result.n,
    count = n.reduce((s, v) => s + v, 0)
  const { table, tables } = pub.createTables()
  const paths = edges.map((e) => e.from + ' → ' + e.to)
  const effectNames = {
    indirect: tx('特定间接', 'Specific indirect'),
    totalIndirect: tx('合计间接', 'Total indirect'),
    total: tx('总效应', 'Total effect'),
  }
  const products = effects.map((e) => effectNames[e.kind] + ' · ' + e.nodes.join(' → '))
  const route = (g: number, i: number) =>
    (group ? labels[g - 1] + ' · ' : '') + effects[i - 1].nodes.join(' → ')
  const contrastName = result.contrasts.map(([g, i, h, j]) => route(g, i) + ' − ' + route(h, j))
  const constrained = !!input.equalPaths?.length
  const parameters = parameterTable(table, labels)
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
      ? tx(
          '{0}。',
          '{0}.',
          labels.map((label, i) => reportLabel(label) + ' <i>n</i> = ' + n[i]).join(tx('，', ', ')),
        )
      : '',
    (input.covariances.length > residualPairs
      ? tx('外生变量允许相关。', 'Exogenous variables may correlate. ')
      : '') +
      residuals +
      (latent ? tx('每个因子首个载荷固定为 1。', 'Each first loading is fixed to 1. ') : '') +
      (ordinal && latent ? tx('测量指标按有序题估计。', 'Indicators are ordinal. ') : '') +
      (ordinal
        ? group || orderedOutcomes.length
          ? tx('使用 Theta 参数化。', 'Theta parameterization.')
          : tx('使用 Delta 参数化。', 'Delta parameterization.')
        : ''),
    group && latent
      ? ordinal
        ? tx(
            '各组测量指标的载荷和阈值相等，首组题目残差方差固定为 1，其他组自由估计。',
            'Indicator loadings and thresholds are equal across groups. Indicator residual variances are fixed to 1 in the first group and free elsewhere.',
          )
        : tx(
            '各组载荷相等，截距自由估计。',
            'Loadings are equal across groups. Intercepts are free.',
          )
      : '',
    orderedOutcomes.length
      ? tx(
          '有序或二分类因变量 {0} 的路径和 R² 均针对潜在连续反应。各组分别估计阈值，条件残差方差固定为 1。',
          'Paths and R² for ordinal or binary outcomes ({0}) refer to their underlying continuous responses. Each group has free thresholds and conditional residual variance fixed to 1.',
          orderedOutcomes.map(reportLabel).join(tx('、', ', ')),
        )
      : '',
    constrained
      ? tx(
          '拟合指标和效应来自指定非标准化路径系数相等的模型。路径差异检验另用自由路径模型。',
          'Fit and effects use the model with the specified unstandardized paths constrained equal. Path differences use the free path model.',
        )
      : '',
    tx('### 拟合指标', '### Model fit'),
    table(tx('拟合指标', 'Model fit'), metrics.headers, [metrics.values(result.fit)]),
    result.fit[1] === 0 ? justIdentified() : '',
    tx('### 直接路径', '### Direct paths'),
    tx('以下 95% 置信区间均为逐项区间。', 'All 95% confidence intervals below are pointwise.'),
    parameters(
      tx('直接路径', 'Direct paths'),
      [tx('路径', 'Path'), ...headers],
      result.paths.map(([g, i, ...r]) => [g, paths[i - 1], ...inference(r)]),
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
        tx('间接效应和总效应', 'Indirect and total effects'),
        [tx('效应与路径', 'Effect and path'), ...headers],
        result.effects.map(([g, i, ...r]) => [g, products[i - 1], ...inference(r)]),
      ),
    )
  if (contrastName.length)
    parts.push(
      tx('### 特定间接效应差', '### Specific indirect effect contrasts'),
      tx(
        '左侧效应减去右侧效应，<i>p</i> 值未校正。Delta 法区间计入两个效应的协方差。',
        'Each contrast subtracts the right effect from the left. The <i>p</i> values are unadjusted. Delta-method intervals account for their covariance.',
      ),
      table(
        tx('特定间接效应差', 'Specific indirect contrasts'),
        [tx('路径差', 'Path difference'), 'ΔB', 'SE', 'z', 'p', '95% CI'],
        result.contrasts.map((r, i) => [contrastName[i], ...inference(r.slice(4))]),
      ),
    )
  parts.push(
    tx('### 标准化路径与效应', '### Standardized paths and effects'),
    tx(
      '按模型估计的{0}标准差换算。Delta 法区间同时计入路径系数和标准差的估计误差。',
      'Standardization uses model-implied {0}standard deviations. Delta-method intervals account for uncertainty in both coefficients and standard deviations.',
      group ? tx('组内', 'within-group ') : '',
    ),
    parameters(
      tx('标准化路径与效应', 'Standardized paths and effects'),
      [tx('效应与路径', 'Effect and path'), tx('标准化 β', 'Standardized β'), 'SE', '95% CI'],
      [
        ...standardized(result.paths, result.standardizedPaths, paths),
        ...standardized(result.effects, result.standardizedEffects, products),
      ],
    ),
  )
  if (contrastName.length)
    parts.push(
      table(
        tx('标准化间接效应差', 'Standardized indirect contrasts'),
        [tx('标准化间接效应差', 'Standardized indirect contrast'), 'Δβ', 'SE', '95% CI'],
        result.contrasts.map((r, i) => [
          contrastName[i],
          pub.estimate(r[10]),
          pub.estimate(r[11]),
          pub.bounds(r[12], r[13]),
        ]),
      ),
    )
  if (result.boot) {
    const used = result.boot.used
    const allNames = [...paths, ...products]
    parts.push(
      tx('### Bootstrap 百分位区间', '### Percentile bootstrap intervals'),
      tx(
        '区间针对非标准化效应。{0}整行有放回抽样，随机种子 {1}，有效 {2} / {3} 次。{4}',
        'Intervals refer to unstandardized effects. Rows sampled with replacement{0}. Seed: {1}. Valid samples: {2} / {3}.{4}',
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
            tx('Bootstrap 百分位区间', 'Percentile bootstrap intervals'),
            [tx('效应与路径', 'Effect and path'), 'Boot SE', '95% CI'],
            result.boot.rows.map(([g, i, se, l, h]) => [
              g,
              allNames[i - 1],
              pub.estimate(se),
              pub.bounds(l, h),
            ]),
          )
        : tx(
            '有效重抽样不足 90%，已省略区间。',
            'Intervals omitted because fewer than 90% of bootstrap samples were valid.',
          ),
    )
    if (result.boot.contrasts.length)
      parts.push(
        table(
          tx('Bootstrap 间接效应差', 'Bootstrap indirect contrasts'),
          [tx('特定间接效应差', 'Specific indirect contrast'), 'Boot SE', '95% CI'],
          result.boot.contrasts.map(([se, l, h], i) => [
            contrastName[i],
            pub.estimate(se),
            pub.bounds(l, h),
          ]),
        ),
      )
  }
  if (group || constrained)
    parts.push(...pathComparisons(table, result, estimator, paths, labels, constrained))
  for (const key of ['loadings', 'covariances'] as const) {
    if (!result[key].length) continue
    parts.push(
      key === 'loadings'
        ? tx('### 测量模型载荷', '### Measurement model loadings')
        : tx('### 协方差与残差协方差', '### Covariances and residual covariances'),
      parameters(
        key === 'loadings'
          ? tx('测量模型载荷', 'Measurement model loadings')
          : tx('协方差与残差协方差', 'Covariances and residual covariances'),
        [
          tx('变量 A', 'Variable A'),
          tx('变量 B', 'Variable B'),
          'B',
          'SE',
          'z',
          'p',
          tx('标准化', 'Standardized'),
        ],
        result[key].map(([g, a, b, est, se, z, q, s]) => [
          g,
          names[a - 1],
          names[b - 1],
          pub.estimate(est),
          se === 0 ? tx('固定', 'Fixed') : pub.estimate(se),
          pub.value(z),
          pub.probability(q),
          key === 'loadings' ? pub.estimate(s) : pub.bounded(s, undefined, 3),
        ]),
      ),
    )
  }
  parts.push(
    tx('### 解释量', '### Explained variance'),
    parameters(
      tx('解释量', 'Explained variance'),
      [tx('变量', 'Variable'), 'R²'],
      result.r2.map(([g, i, v]) => [g, names[i - 1], pub.bounded(v, undefined, 3)]),
    ),
  )
  return { report: parts.filter(Boolean).join('\n\n'), tables }
}
