import { type CfaPreparationOptions, prepareCfa } from 'psychpen/sem'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { adjust } from './adjust'
import { coefficient, interval, probability, stat, table } from './analysisResult'
import { fitColumns, parameterTable } from './latentReport'
import { reportLabel } from './reportLabel'
import { runLatent } from './runLatent'

export async function cfaReport(
  rows: DataRow[],
  options: CfaPreparationOptions,
  signal: AbortSignal,
) {
  const { factors, estimator, missing, group, invariance = 'strict' } = options
  const { input, labels, items, ordinal, groupLabels, levels, orderedGroups, binary, last } =
    prepareCfa(rows, options)
  const result = await runLatent(input, signal)
  const { n } = result
  const used = n.reduce((a, b) => a + b, 0)
  const groupNames = groupLabels.map(reportLabel)
  const names = labels.map(reportLabel)
  const parameters = parameterTable(groupNames)
  const metrics = fitColumns(ordinal)
  function fitRow(label: string, [status, ...values]: number[]) {
    return [
      label,
      [tx('拟合失败', 'Fit failed'), tx('需检查', 'Check fit'), tx('收敛', 'Converged')][status],
      ...metrics.values(values),
    ]
  }
  const levelsText = [
    tx('形态等价', 'Configural'),
    ...(orderedGroups ? [tx('阈值等价', 'Threshold invariance')] : []),
    tx('弱等价（载荷）', 'Metric (loadings)'),
    ordinal
      ? tx('强等价（阈值、载荷、截距）', 'Scalar (thresholds, loadings and intercepts)')
      : tx('强等价（载荷、截距）', 'Scalar (loadings and intercepts)'),
    tx('严格等价（再约束残差）', 'Strict (plus residuals)'),
  ]
  const fit = result.fit
  const fits = [fitRow(group ? levelsText[0] : tx('指定模型', 'Specified model'), fit)]
  const differences: (number | string)[][] = []
  if (result.single)
    fits.push(fitRow(tx('单因子竞争模型', 'One-factor alternative'), result.single))
  let previous = fit
  for (const { level: i, fit: current, diff } of result.steps) {
    fits.push(fitRow(levelsText[i], current))
    const [delta, df, p] = diff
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
  let constraints = ''
  if (orderedGroups && last > 0) {
    if (binary)
      constraints = tx(
        '含二分类题，阈值、载荷和截距需一起约束，不单独检验弱等价。',
        ' Binary items require joint constraints on thresholds, loadings and intercepts. The metric step is omitted.',
      )
    else if (levels.every((v) => v === 3))
      constraints = tx(
        '所有题均为三分类，阈值等价不单独检验。',
        ' All items have three categories. The separate threshold step is omitted.',
      )
  }
  const parts = [
    tx('## 验证性因素分析（CFA）', '## Confirmatory factor analysis (CFA)'),
    tx(
      '采用 {0} 估计{1}。{2}，使用 {3} 条记录{4}。{5}',
      'Estimator: {0}{1}. {2}. Included {3} cases{4}.{5}',
      estimator,
      estimator === 'ML'
        ? ''
        : tx('（校正 χ² 与缩放拟合指标）', ' (corrected χ² and scaled fit indices)'),
      missing === 'fiml'
        ? tx('全信息极大似然法（FIML）', 'Full information maximum likelihood (FIML)')
        : tx('整行删除', 'Listwise deletion'),
      used,
      used < rows.length ? tx('，排除 {0} 条', ', excluded {0}', rows.length - used) : '',
      group ? tx('按“{0}”分组。', ' Grouped by “{0}”.', reportLabel(group)) : '',
    ),
    ...(group
      ? [
          tx(
            '{0}。',
            '{0}.',
            groupNames.map((name, i) => `${name} n = ${n[i]}`).join(tx('，', ', ')),
          ),
        ]
      : []),
    orderedGroups
      ? tx(
          '多组有序题采用 Wu & Estabrook (2016) 识别法、theta 参数化和潜变量方差定标。{0}',
          'Ordinal multigroup models use Wu & Estabrook (2016) identification, theta parameterization and unit latent variances for scaling.{0}',
          constraints,
        )
      : tx(
          '各因子的第一个指标载荷固定为 1。{0}残差互不相关。',
          'Each first loading is fixed to 1. {0}Residuals are uncorrelated.',
          factors.length > 1 ? tx('因子间允许相关，', 'Factors may correlate. ') : '',
        ),
    ...(ordinal && !orderedGroups
      ? [
          tx(
            '每道题潜在反应的总方差固定为 1（Delta 参数化）。',
            'Each underlying item response has a total variance of 1 (Delta parameterization).',
          ),
        ]
      : []),
    tx('### 拟合指标', '### Model fit'),
    table([tx('模型', 'Model'), tx('状态', 'Status'), ...metrics.headers], fits),
  ]
  if (
    fit[0] !== 2 ||
    (result.single && result.single[0] !== 2) ||
    result.steps.some((step) => step.fit[0] !== 2)
  )
    parts.push(
      tx(
        '> 部分模型拟合异常，请检查负方差、因子相关和模型识别。',
        '> Check negative variances, factor correlations and model identification for the flagged fits.',
      ),
    )
  if (fit[2] === 0)
    parts.push(
      tx('> 指定模型恰好识别（df = 0）。', '> The specified model is just identified (df = 0).'),
    )
  if (differences.length)
    parts.push(
      tx('### 测量等价性', '### Measurement invariance'),
      tx(
        '每层与前一层做嵌套模型比较。ΔCFI、ΔRMSEA 和 ΔSRMR 均为本层减前一层。',
        'Each step compares nested models. ΔCFI, ΔRMSEA and ΔSRMR equal the current value minus the previous value.',
      ),
      table(
        [
          tx('约束层级', 'Constraints'),
          tx('差异 χ²', 'Δχ²'),
          'Δdf',
          'p',
          'ΔCFI',
          'ΔRMSEA',
          'ΔSRMR',
        ],
        differences,
      ),
    )
  parts.push(
    tx(
      '### {0}的因子载荷',
      '### Factor loadings · {0}',
      group ? tx('形态等价模型', 'Configural model') : tx('指定模型', 'Specified model'),
    ),
    parameters(
      [
        tx('因子', 'Factor'),
        tx('题目', 'Item'),
        'B',
        'SE',
        'z',
        'p',
        tx('标准化载荷', 'Standardized loading'),
        'R²',
      ],
      result.loadings.map(([g, f, item, b, se, z, p, standard]) => [
        g,
        names[f - 1],
        reportLabel(items[item - 1]),
        coefficient(b),
        se === 0 ? tx('固定', 'Fixed') : coefficient(se),
        stat(z),
        probability(p),
        stat(standard),
        stat(standard ** 2),
      ]),
    ),
  )
  if (result.quality.length) {
    const quality = result.quality
    parts.push(
      tx(
        '### 组合信度与平均方差提取量',
        '### Composite reliability and average variance extracted',
      ),
      tx(
        '按完全标准化载荷计算。{0}',
        'Based on fully standardized loadings.{0}',
        ordinal
          ? tx(
              '有序题按潜在连续反应估计。',
              ' For ordinal items, estimates refer to underlying continuous responses.',
            )
          : '',
      ),
      parameters(
        [tx('因子', 'Factor'), tx('组合信度 CR', 'Composite reliability (CR)'), 'AVE', '√AVE'],
        quality.map(([g, f, cr, ave]) => [
          g,
          names[f - 1],
          stat(cr),
          stat(ave),
          stat(Math.sqrt(ave)),
        ]),
      ),
    )
    if (quality.some((row) => row[4] === 1))
      parts.push(
        tx(
          '存在负载荷，请核对反向计分与因子方向。',
          'Negative loadings. Check reverse scoring and factor direction.',
        ),
      )
  }
  if (result.htmt.length)
    parts.push(
      tx('### 区分效度 · HTMT', '### Discriminant validity · HTMT'),
      tx(
        '按题间相关的绝对值计算。{0}',
        'Based on absolute item correlations.{0}',
        ordinal
          ? tx(
              '有序题使用潜在连续反应相关。',
              ' Ordinal items use underlying response correlations.',
            )
          : missing === 'fiml'
            ? tx(
                '采用 FIML 的无约束样本协方差估计。',
                ' Covariances come from the unrestricted FIML model.',
              )
            : '',
      ),
      parameters(
        [tx('因子 A', 'Factor A'), tx('因子 B', 'Factor B'), 'HTMT'],
        result.htmt.map(([g, a, b, r]) => [g, names[a - 1], names[b - 1], stat(r)]),
      ),
    )
  const adjusted = adjust(
    result.means.map((r) => r[5]),
    'holm',
  )
  if (result.unstable)
    parts.push(
      tx(
        '> 强等价模型的潜均值标准误超过参照组的 10 个标准差，估计很不稳定，请检查类别频数与定标。',
        '> A latent mean SE exceeds 10 reference-group SDs under scalar invariance. Check category counts and scaling.',
      ),
    )
  if (result.means.length)
    parts.push(
      tx('### 强等价模型的潜均值比较', '### Latent mean comparisons under scalar invariance'),
      tx(
        '以 {0} 的潜均值为 0，报告各组减去参照组的非标准化差值。Holm 校正覆盖表内全部比较，区间为逐项 95% CI。',
        'The latent mean of {0} is fixed to zero. Differences are unstandardized and relative to this group. Holm adjustment covers all comparisons. Each 95% CI is unadjusted.',
        groupNames[0],
      ),
      parameters(
        [
          tx('因子', 'Factor'),
          tx('潜均值差', 'Latent mean difference'),
          'SE',
          'z',
          'p',
          'Holm p',
          '95% CI',
        ],
        result.means.map(([g, f, b, se, z, p, l, h], index) => [
          g,
          names[f - 1],
          coefficient(b),
          coefficient(se),
          stat(z),
          probability(p),
          probability(adjusted[index]),
          interval(l, h),
        ]),
      ),
    )
  else if (group && (invariance === 'strict' || invariance === 'scalar'))
    parts.push(
      tx(
        '强等价模型未能可靠估计潜均值差，已省略比较。',
        'Latent mean differences were unstable under scalar invariance and are omitted.',
      ),
    )
  if (result.correlations.length)
    parts.push(
      tx('### 因子相关', '### Factor correlations'),
      parameters(
        [tx('因子 A', 'Factor A'), tx('因子 B', 'Factor B'), 'r'],
        result.correlations.map(([g, a, b, r]) => [g, names[a - 1], names[b - 1], stat(r)]),
      ),
    )
  return parts.join('\n\n')
}
