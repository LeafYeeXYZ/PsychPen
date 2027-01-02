import type { MeasurementOptions, MeasurementValidity } from 'psychpen/sem'

import { tx } from '../locale'
import * as pub from '../publication/table'
import { undefinedHtmt, type ModelTable } from './latentReport'

export function measurementName(kind: MeasurementOptions['kind']) {
  switch (kind) {
    case 'cfa':
      return tx('一阶 CFA', 'First-order CFA')
    case 'secondOrder':
      return tx('二阶 CFA', 'Second-order CFA')
    case 'bifactor':
      return tx('双因子模型', 'Bifactor')
    case 'method':
      return tx('方法因子模型', 'Method factor model')
    case 'mtmm':
      return tx('多特质多方法模型 (MTMM)', 'Multitrait–multimethod model (MTMM)')
  }
}

function scaling(kind: MeasurementOptions['kind']) {
  switch (kind) {
    case 'cfa':
      return tx('各因子方差固定为 1。', 'Factor variances are fixed to 1.')
    case 'secondOrder':
      return tx(
        '二阶因子方差和各一阶因子残差方差固定为 1。二阶载荷列为从二阶因子到一阶因子的回归系数。',
        'The second-order factor variance and first-order disturbance variances are fixed to 1. Regressions of first-order factors on the second-order factor give the higher-order loadings.',
      )
    case 'bifactor':
      return tx(
        '一般因子与各特定因子两两正交，方差均固定为 1。',
        'The general and specific factors are mutually orthogonal with variances fixed to 1.',
      )
    case 'method':
      return tx(
        '因子方差固定为 1。各方法因子彼此正交，也与特质因子正交。',
        'Factor variances are fixed to 1. Method factors are orthogonal to each other and to the traits.',
      )
    case 'mtmm':
      return tx(
        '因子方差固定为 1。特质之间、方法之间各自允许相关，特质与方法正交。',
        'Factor variances are fixed to 1. Traits may correlate with one another, as may methods. Traits and methods are orthogonal.',
      )
  }
}

const ciCell = (ci?: [number, number]) => (ci ? pub.boundedCI(...ci, 3) : '—')
const value = (estimate?: number) => pub.bounded(estimate ?? NaN, undefined, 3)

export function measurementReport(
  table: ModelTable,
  kind: MeasurementOptions['kind'],
  result?: MeasurementValidity,
) {
  const parts = [scaling(kind)]
  if (!result) {
    parts.push(
      tx(
        '只有解恰当且局部可识别时才报告信效度。',
        'Reliability and validity require a proper, locally identified solution.',
      ),
    )
    return parts
  }
  const { total, general, factors, htmt, bootstrap } = result
  const raw = total.rawCr !== undefined
  const intervals = !!total.crCI
  const ave = factors.some((f) => f.ave !== undefined)
  const h = factors.some((f) => f.h !== undefined) || general?.h !== undefined
  const composites = [
    { ...total, name: tx('总分', 'Total'), ave: undefined, aveCI: undefined },
    ...factors,
  ]
  parts.push(
    tx('#### 组合信度与效度', '#### Composite reliability and validity'),
    table(
      tx('组合信度与效度', 'Composite reliability and validity'),
      [
        tx('量表', 'Scale'),
        'CR',
        ...(intervals ? ['CR 95% CI'] : []),
        ...(raw ? [tx('原始 CR', 'Raw CR')] : []),
        ...(ave ? ['AVE', ...(intervals ? ['AVE 95% CI'] : [])] : []),
      ],
      composites.map((c) => [
        c.name,
        value(c.cr),
        ...(intervals ? [ciCell(c.crCI)] : []),
        ...(raw ? [value(c.rawCr)] : []),
        ...(ave ? [value(c.ave), ...(intervals ? [ciCell(c.aveCI)] : [])] : []),
      ]),
    ),
    raw
      ? tx(
          'CR 表示标准化题目等权求和的模型信度，原始 CR 使用原始单位求和。',
          'CR estimates model-based reliability for an unweighted sum of standardized items. Raw CR uses the sum in original units.',
        )
      : tx(
          'CR 估计各题潜在连续反应等权求和的信度，不适用于观测类别分数之和。',
          'CR estimates the reliability of the unweighted sum of continuous latent responses. It does not describe the sum of observed category scores.',
        ),
  )
  if (kind === 'mtmm' || kind === 'method')
    parts.push(
      tx(
        '方法效应计入总方差，不计入特质信号。',
        'Method effects contribute to total variance and are excluded from trait variance.',
      ),
    )
  if (ave)
    parts.push(
      tx(
        'AVE 表示因子平均解释的题目方差比例。',
        'AVE is the average proportion of item variance explained by the factor.',
      ),
    )
  if (htmt.length)
    parts.push(
      table(
        'HTMT',
        [
          tx('因子 1', 'Factor 1'),
          tx('因子 2', 'Factor 2'),
          'HTMT',
          ...(intervals ? ['95% CI'] : []),
        ],
        htmt.map((pair) => [
          pair.first,
          pair.second,
          pub.estimate(pair.estimate),
          ...(intervals ? [pair.ci ? pub.bounds(...pair.ci) : '—'] : []),
        ]),
      ),
      tx(
        'HTMT 越大，跨因子题目相关相对越强，区分效度越值得检查。',
        'Higher HTMT indicates stronger between-factor item correlations relative to within-factor correlations, warranting closer scrutiny of discriminant validity.',
      ),
    )
  if (htmt.some((pair) => !Number.isFinite(pair.estimate))) parts.push(undefinedHtmt())
  if (bootstrap) {
    const { used, requested, failed } = bootstrap
    parts.push(
      tx('Bootstrap 有效 {0} / {1} 次。', 'Retained {0} / {1} bootstrap draws.', used, requested),
    )
    if (used !== requested)
      parts.push(
        tx(
          '拟合失败 {0} 次，解不恰当或未识别 {1} 次，有序类别缺失 {2} 次，统计量无定义 {3} 次。',
          'Discarded draws included {0} fit failures, {1} improper or unidentified solutions, {2} draws missing ordinal categories and {3} with undefined statistics.',
          failed.fit,
          failed.improper,
          failed.categories,
          failed.undefined,
        ),
      )
    parts.push(
      intervals
        ? tx(
            '逐项 95% 百分位区间使用同一批有效重抽样。',
            'The pointwise 95% percentile intervals use the same retained draws.',
          )
        : tx(
            '有效比例低于 90%，不报告区间。',
            'Fewer than 90% of draws were usable. Intervals are omitted.',
          ),
    )
  }
  if (general?.omegaH !== undefined) {
    parts.push(
      tx('#### 双因子方差分解', '#### Bifactor variance decomposition'),
      table(
        tx('双因子方差分解', 'Bifactor variance decomposition'),
        [
          tx('总分', 'Total'),
          'ωH',
          ...(raw ? [tx('原始 ωH', 'Raw ωH')] : []),
          'ECV',
          ...(general.puc !== undefined ? ['PUC'] : []),
        ],
        [
          [
            general.name,
            value(general.omegaH),
            ...(raw ? [value(general.rawOmegaH)] : []),
            value(general.ecv),
            ...(general.puc !== undefined ? [value(general.puc)] : []),
          ],
        ],
      ),
      table(
        tx('分量表 ωHS', 'Subscale ωHS'),
        [tx('分量表', 'Subscale'), 'ωHS', ...(raw ? [tx('原始 ωHS', 'Raw ωHS')] : [])],
        factors.map((f) => [f.name, value(f.omegaHS), ...(raw ? [value(f.rawOmegaHS)] : [])]),
      ),
      tx(
        'CR 同时计入一般和特定因子。ωH 表示一般因子解释的总分方差比例，ωHS 表示特定因子独自解释的分量表方差比例，计分方式与 CR 相同。',
        'CR includes both general and specific factors. Using the same scoring as CR, ωH is the general factor’s share of total score variance and ωHS is the specific factor’s unique share of subscale variance.',
      ),
      tx(
        'ECV 和 I-ECV 分别表示一般因子占全量表和单题共同方差的比例。',
        'ECV and I-ECV give the general factor’s share of common variance across the scale and within each item, respectively.',
      ),
      general.puc === undefined
        ? tx('残差相关时不报告 PUC。', 'PUC is omitted for correlated residuals.')
        : tx(
            'PUC 是不共享特定因子的题对比例。',
            'PUC is the share of item pairs without a common specific factor.',
          ),
    )
    if (general.items?.length)
      parts.push(
        table(
          'I-ECV',
          [tx('题目', 'Item'), 'I-ECV'],
          general.items.map((row) => [row.item, value(row.iecv)]),
        ),
      )
  }
  const constructs = general ? [general, ...factors] : factors
  parts.push(
    tx('#### 因子测量质量', '#### Factor measurement quality'),
    table(
      tx('因子测量质量', 'Factor measurement quality'),
      [
        tx('因子', 'Factor'),
        ...(h ? [tx('构念可复制性 H', 'Construct replicability H')] : []),
        tx('得分确定性 FD', 'Score determinacy FD'),
      ],
      constructs.map((c) => [c.name, ...(h ? [value(c.h)] : []), value(c.fd)]),
    ),
    tx(
      'FD 为因子与基于全部指标的回归得分之间的模型相关。',
      'FD is the model-implied correlation between a factor and its regression score based on all indicators.',
    ),
  )
  if (h)
    parts.push(
      tx('H 根据各因子自身的标准化载荷计算。', 'H uses each factor’s own standardized loadings.'),
    )
  return parts
}
