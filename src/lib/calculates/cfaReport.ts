import { type CfaPreparationOptions, prepareCfa } from 'psychpen/sem'

import type { DataRow } from '../../types'
import { tx, type Translate } from '../locale'
import * as pub from '../publication/table'
import { adjust } from './adjust'
import {
  correction,
  fitColumns,
  justIdentified,
  parameterTable,
  undefinedHtmt,
} from './latentReport'
import { reportLabel } from './reportLabel'
import { runLatent } from './runLatent'

export function releaseLabels(tr: Translate) {
  return {
    loading: tr('载荷', 'Loading'),
    intercept: tr('截距', 'Intercept'),
    threshold: tr('阈值', 'Threshold'),
    residual: tr('残差方差', 'Residual variance'),
  }
}

export async function cfaReport(
  rows: DataRow[],
  options: CfaPreparationOptions,
  signal: AbortSignal,
) {
  const { factors, estimator, missing, group, invariance = 'strict', release = [] } = options
  const { input, labels, items, ordinal, groupLabels, levels, orderedGroups, binary, last } =
    prepareCfa(rows, options)
  const result = await runLatent(input, signal)
  const { n } = result
  const used = n.reduce((a, b) => a + b, 0)
  const groupNames = groupLabels.map(reportLabel)
  const { table, tables } = pub.createTables()
  const parameters = parameterTable(table, groupLabels)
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
  const firstStep = {
    threshold: 1,
    loading: ordinal ? 2 : 1,
    intercept: ordinal ? 3 : 2,
    residual: ordinal ? 4 : 3,
  }
  function stepLabel(i: number) {
    return release.some((r) => firstStep[r.parameter] <= i)
      ? tx('部分{0}', 'Partial · {0}', levelsText[i])
      : levelsText[i]
  }
  const partialScalar = release.some((r) => r.parameter !== 'residual')
  const fit = result.fit
  const fits = [fitRow(group ? levelsText[0] : tx('指定模型', 'Specified model'), fit)]
  const differences: pub.Cell[][] = []
  if (result.single)
    fits.push(fitRow(tx('单因子竞争模型', 'One-factor alternative'), result.single))
  let previous = fit
  for (const { level: i, fit: current, diff } of result.steps) {
    fits.push(fitRow(stepLabel(i), current))
    const [delta, df, p] = diff
    differences.push([
      stepLabel(i),
      pub.estimate(delta),
      Number.isFinite(df) ? df : '—',
      pub.probability(p),
      pub.estimate(current[4] - previous[4]),
      pub.estimate(current[6] - previous[6]),
      pub.estimate(current[9] - previous[9]),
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
    else if (!input.steps.includes(1))
      constraints = tx(
        '释放约束后没有可单独检验的阈值等价约束。',
        ' After releasing constraints, no separate threshold test is available.',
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
            '{0}。参照组为 {1}。',
            '{0}. Reference group is {1}.',
            groupNames.map((name, i) => `${name} <i>n</i> = ${n[i]}`).join(tx('，', ', ')),
            groupNames[0],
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
    table(
      tx('拟合指标', 'Model fit'),
      [tx('模型', 'Model'), tx('状态', 'Status'), ...metrics.headers],
      fits,
    ),
  ]
  const models = [fit, ...result.steps.map((step) => step.fit)]
  if (result.single) models.push(result.single)
  if (models.some(([status]) => status !== 2))
    parts.push(
      tx(
        '> 拟合异常的模型估计不可靠，请检查负方差、因子相关和模型识别。',
        '> Estimates from flagged models are unreliable. Check negative variances, factor correlations and model identification.',
      ),
    )
  if (models.some((model) => model[2] === 0)) parts.push(justIdentified())
  if (release.length) {
    const parameterLabels = releaseLabels(tx)
    parts.push(
      tx('### 释放的跨组相等约束', '### Released equality constraints across groups'),
      table(
        tx('释放的约束', 'Released constraints'),
        [tx('组别', 'Group'), tx('题目', 'Item'), tx('参数', 'Parameter')],
        release.map(({ group: label, item, parameter, threshold }) => [
          label,
          item,
          parameter === 'threshold'
            ? threshold === undefined
              ? tx('全部阈值', 'All thresholds')
              : tx('第 {0} 个阈值', 'Threshold {0}', threshold)
            : parameterLabels[parameter],
        ]),
      ),
    )
  }
  if (differences.length)
    parts.push(
      tx('### 测量等价性', '### Measurement invariance'),
      tx(
        '每层与前一层做嵌套模型比较。ΔCFI、ΔRMSEA 和 ΔSRMR 均为本层减前一层。{0}',
        'Each step compares nested models. ΔCFI, ΔRMSEA and ΔSRMR equal the current value minus the previous value.{0}',
        correction(estimator),
      ),
      table(
        tx('测量等价性', 'Measurement invariance'),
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
  if (result.steps.some(({ diff }) => !Number.isFinite(diff[2])))
    parts.push(
      tx(
        '破折号表示该层与上一层无法进行有效的 χ² 差异检验。',
        'A dash in the Δχ² test indicates that a valid comparison with the preceding model was unavailable.',
      ),
    )
  parts.push(
    tx(
      '### {0}的因子载荷',
      '### Factor loadings · {0}',
      group ? tx('形态等价模型', 'Configural model') : tx('指定模型', 'Specified model'),
    ),
    parameters(
      tx('因子载荷', 'Factor loadings'),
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
        labels[f - 1],
        items[item - 1],
        pub.estimate(b),
        se === 0 ? tx('固定', 'Fixed') : pub.estimate(se),
        pub.value(z),
        pub.probability(p),
        pub.estimate(standard),
        pub.bounded(standard ** 2, undefined, 3),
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
        tx('组合信度与平均方差提取量', 'Composite reliability and AVE'),
        [tx('因子', 'Factor'), tx('组合信度 CR', 'Composite reliability (CR)'), 'AVE', '√AVE'],
        quality.map(([g, f, cr, ave]) => [
          g,
          labels[f - 1],
          pub.bounded(cr, undefined, 3),
          pub.bounded(ave, undefined, 3),
          pub.bounded(Math.sqrt(ave), undefined, 3),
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
  } else
    parts.push(
      tx(
        '模型未得到恰当解，省略 CR 和 AVE。',
        'CR and AVE are omitted because the model did not yield a proper solution.',
      ),
    )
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
        'HTMT',
        [tx('因子 A', 'Factor A'), tx('因子 B', 'Factor B'), 'HTMT'],
        result.htmt.map(([g, a, b, r]) => [g, labels[a - 1], labels[b - 1], pub.estimate(r)]),
      ),
    )
  if (result.htmt.some((row) => !Number.isFinite(row[3]))) parts.push(undefinedHtmt())
  if (result.unstable)
    parts.push(
      tx(
        '> 强等价模型的潜均值标准误超过参照组的 10 个标准差，估计很不稳定，请检查类别频数与定标。',
        '> A latent mean SE exceeds 10 reference-group SDs under scalar invariance. Check category counts and scaling.',
      ),
    )
  const pairs = result.pairwiseMeans
  if (pairs.length) {
    const planned = (groupNames.length * (groupNames.length - 1) * labels.length) / 2
    const unavailable = planned - pairs.length
    const adjusted = adjust(
      pairs.map((r) => r[6]).concat(Array<number>(unavailable).fill(NaN)),
      'holm',
    )
    if (unavailable)
      parts.push(
        tx(
          '有 {0} 项潜均值比较无法可靠估计，已从表中省略，仍计入 Holm 校正。',
          '{0} latent mean comparisons could not be estimated reliably. They count toward the Holm adjustment but are omitted from the table.',
          unavailable,
        ),
      )
    const pairLabel = (g: number, against: number) =>
      groupNames.length === 2
        ? groupLabels[g - 1]
        : `${groupLabels[g - 1]} − ${groupLabels[against - 1]}`
    const pairHeader =
      groupNames.length === 2 ? tx('组别', 'Group') : tx('组别差', 'Group contrast')
    parts.push(
      partialScalar
        ? tx(
            '### 部分强等价模型的潜均值比较',
            '### Latent mean comparisons under partial scalar invariance',
          )
        : tx('### 强等价模型的潜均值比较', '### Latent mean comparisons under scalar invariance'),
      groupNames.length === 2
        ? tx(
            '以 {0} 的潜均值为 0，报告另一组减去参照组的差值。',
            'The latent mean of {0} is fixed to zero. Differences are the other group’s means minus those of {0}.',
            groupNames[0],
          )
        : tx(
            '以 {0} 的潜均值为 0，两两比较按表中前组减后组。',
            'The latent mean of {0} is fixed to zero. Each contrast subtracts the second group from the first.',
            groupNames[0],
          ),
      tx(
        'Holm 校正覆盖全部因子和组别对的潜均值差检验，区间为逐项 95% CI。',
        'Holm adjustment covers mean differences across all factors and group pairs. Each 95% CI is unadjusted.',
      ),
      table(
        tx('潜均值比较', 'Latent mean comparisons'),
        [
          pairHeader,
          tx('因子', 'Factor'),
          tx('潜均值差', 'Latent mean difference'),
          'SE',
          'z',
          'p',
          'Holm p',
          '95% CI',
        ],
        pairs.map(([g, against, f, b, se, z, p, l, h], index) => [
          pairLabel(g, against),
          labels[f - 1],
          pub.estimate(b),
          pub.estimate(se),
          pub.value(z),
          pub.probability(p),
          pub.probability(adjusted[index]),
          pub.bounds(l, h),
        ]),
      ),
      tx('### 潜均值差的效应量', '### Effect sizes for latent mean differences'),
      ordinal
        ? tx(
            '参照组 {0} 的各因子标准差固定为 1，潜均值差即为标准化差值。',
            'Each factor SD is fixed to 1 in the reference group {0}, so the mean differences are already standardized.',
            groupNames[0],
          )
        : tx(
            '潜均值差除以参照组 {0} 对应因子的潜标准差。标准误和区间计入该标准差的估计误差。',
            'Each difference is divided by the corresponding factor SD in the reference group {0}. SEs and intervals account for uncertainty in this SD.',
            groupNames[0],
          ),
    )
    if (!ordinal)
      parts.push(
        table(
          tx('潜均值差的效应量', 'Latent mean effect sizes'),
          [
            pairHeader,
            tx('因子', 'Factor'),
            tx('参照组 SD', 'Reference SD'),
            tx('标准化差值', 'Standardized difference'),
            'SE',
            '95% CI',
          ],
          pairs.map(([g, against, f, , , , , , , sd, effect, se, , , low, high]) => [
            pairLabel(g, against),
            labels[f - 1],
            pub.estimate(sd),
            pub.estimate(effect),
            pub.estimate(se),
            pub.bounds(low, high),
          ]),
        ),
      )
  } else if (group && (invariance === 'strict' || invariance === 'scalar'))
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
        tx('因子相关', 'Factor correlations'),
        [tx('因子 A', 'Factor A'), tx('因子 B', 'Factor B'), 'r'],
        result.correlations.map(([g, a, b, r]) => [
          g,
          labels[a - 1],
          labels[b - 1],
          pub.bounded(r, undefined, 3),
        ]),
      ),
    )
  return { report: parts.join('\n\n'), tables }
}
