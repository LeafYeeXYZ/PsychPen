import { tx } from '../locale'
import * as pub from '../publication/table'
import {
  cells,
  correction,
  estimateHeaders,
  fitMetrics,
  sampleNote,
  type Analysis,
} from './advancedSemTables'
import { justIdentified, type ModelTable } from './latentReport'
import { reportLabel } from './reportLabel'

type Longitudinal = Analysis<'longitudinal'>
type HigherOrder = Analysis<'secondOrderInvariance'>
type AnalysisResult = Longitudinal | HigherOrder
type Contrast = AnalysisResult['result']['pairwiseMeans'][number]

function levels() {
  return {
    configural: tx('形态等价', 'Configural'),
    thresholds: tx('阈值等价', 'Thresholds'),
    metric: tx('弱等价（载荷）', 'Metric (loadings)'),
    scalar: tx('强等价', 'Scalar'),
    strict: tx('严格等价', 'Strict'),
    firstJoint: tx(
      '阈值、一阶载荷与题目截距',
      'Thresholds, first-order loadings and item intercepts',
    ),
    firstMetric: tx('一阶载荷', 'First-order loadings'),
    secondMetric: tx('二阶载荷', 'Second-order loadings'),
    firstScalar: tx('题目截距', 'Item intercepts'),
    secondScalar: tx('一阶因子截距', 'First-order factor intercepts'),
    firstStrict: tx('题目残差方差', 'Item residual variances'),
    secondStrict: tx('一阶因子扰动方差', 'First-order disturbance variances'),
  }
}

function modelFits(analysis: AnalysisResult) {
  if (analysis.kind === 'longitudinal') return analysis.result.steps
  return analysis.result.invariance.map(({ level, fit, difference }) => ({
    level,
    proper: true,
    fit: { ...fit, chi: fit.chiSquare, rmseaLower: fit.rmseaCI[0], rmseaUpper: fit.rmseaCI[1] },
    difference: difference && { ...difference, chi: difference.chiSquare },
  }))
}

function released(table: ModelTable, analysis: AnalysisResult) {
  const { release } = analysis.options
  if (!release?.length) return []
  const names = {
    intercept: tx('截距', 'Intercept'),
    loading: tx('载荷', 'Loading'),
    residual: tx('残差方差', 'Residual variance'),
    threshold: tx('阈值', 'Threshold'),
  }
  return [
    tx('### 释放的相等约束', '### Released equality constraints'),
    table(
      tx('释放的相等约束', 'Released equality constraints'),
      [
        ...(analysis.kind === 'longitudinal' ? [] : [tx('组别', 'Group')]),
        tx('指标', 'Indicator'),
        tx('参数', 'Parameter'),
      ],
      release.map((r) => [
        ...('group' in r ? [r.group] : []),
        r.item,
        r.parameter === 'threshold'
          ? r.threshold === undefined
            ? tx('全部阈值', 'All thresholds')
            : names.threshold + ' ' + r.threshold
          : names[r.parameter],
      ]),
    ),
  ]
}

function contrastCells(v: Contrast | Contrast['standardized']) {
  return cells('ci' in v ? { ...v, lower: v.ci[0], upper: v.ci[1] } : v)
}

function means(table: ModelTable, analysis: AnalysisResult) {
  const contrasts = analysis.result.pairwiseMeans
  if (!contrasts.length) {
    const scalar =
      analysis.kind === 'longitudinal'
        ? analysis.result.steps.some((s) => s.level === 'scalar')
        : analysis.result.invariance.some((s) => s.level === 'secondScalar')
    return scalar
      ? [
          tx(
            '强等价模型未能可靠估计潜均值差，已省略比较。',
            'Latent mean differences were unstable under scalar invariance and are omitted.',
          ),
        ]
      : []
  }
  const partial = contrasts[0].level === 'partialScalar'
  const reference =
    analysis.kind === 'longitudinal' ? analysis.result.reference : analysis.result.referenceGroup
  return [
    tx('### 潜均值差', '### Latent mean differences'),
    tx(
      '采用{0}模型，按左侧减右侧计算。标准化差值以 {1} 的潜变量标准差为单位。<i>p</i> 值未校正，95% 区间为逐项区间。',
      'Estimates use {0} and subtract the right side from the left. Standardized differences use the latent SD in {1}. The <i>p</i> values are unadjusted and the 95% intervals are pointwise.',
      partial ? tx('部分强等价', 'partial scalar invariance') : tx('强等价', 'scalar invariance'),
      reportLabel(reference),
    ),
    table(
      tx('潜均值差', 'Latent mean differences'),
      [
        tx('比较', 'Contrast'),
        tx('因子', 'Factor'),
        tx('参照 SD', 'Reference SD'),
        tx('尺度', 'Scale'),
        ...estimateHeaders(),
      ],
      contrasts.flatMap((v) => {
        const name = 'wave' in v ? v.wave : v.group
        const pair = [name + ' − ' + v.against, v.factor, pub.estimate(v.referenceSD)]
        return [
          [...pair, tx('原始', 'Raw'), ...contrastCells(v)],
          [...pair, tx('标准化', 'Standardized'), ...contrastCells(v.standardized)],
        ]
      }),
    ),
  ]
}

function design(analysis: AnalysisResult) {
  if (analysis.kind === 'longitudinal') {
    const { reference, waves, steps } = analysis.result
    const joint =
      steps.some((s) => s.level === 'scalar') && !steps.some((s) => s.level === 'metric')
    return [
      tx('## 纵向测量等价性', '## Longitudinal measurement invariance'),
      tx(
        '参照波次为 {0}。联合拟合 {1} 的重复测量，允许各波因子相关，并估计同一题目跨波次的残差协方差。',
        'Reference wave = {0}. The joint model of repeated measurements at {1} allows correlated factors and residual covariances for the same item across waves.',
        reportLabel(reference),
        waves.map(reportLabel).join(tx('、', ', ')),
      ),
      analysis.result.estimator === 'WLSMV'
        ? tx(
            '有序题采用 Theta 参数化，以参照波次的单位因子方差定标。',
            'Ordinal items use Theta parameterization and unit factor variances at the reference wave.',
          )
        : '',
      joint
        ? tx(
            '含二分类题，阈值、载荷和截距联合检验，不单独检验弱等价。',
            'Binary items require a joint test of thresholds, loadings and intercepts. The separate metric step is omitted.',
          )
        : '',
    ]
  }
  const { general, groups, referenceGroup, markers } = analysis.result
  return [
    tx('## 二阶因素测量等价性', '## Second-order measurement invariance'),
    tx(
      '二阶因子为 {0}，参照组为 {1}。各组样本量为 {2}。',
      'Second-order factor = {0}. Reference group = {1}. Group sizes are {2}.',
      reportLabel(general),
      reportLabel(referenceGroup),
      groups.map((g) => reportLabel(g.name) + ' (<i>n</i> = ' + g.n + ')').join(tx('，', ', ')),
    ),
    analysis.result.estimator === 'WLSMV'
      ? tx('有序题采用 Theta 参数化。', 'Ordinal items use Theta parameterization.')
      : '',
    analysis.result.invariance.some(({ level }) => level === 'firstJoint')
      ? tx(
          '含二分类题，联合检验阈值、一阶载荷和题目截距，再检验二阶载荷。',
          'With binary items, thresholds, first-order loadings and item intercepts are tested jointly before second-order loadings.',
        )
      : '',
    tx(
      '各层标记指标的载荷固定为 1，分别为 {0}。',
      'Marker loadings are fixed to 1 for {0}.',
      markers
        .map(({ factor, item }) => reportLabel(factor) + ' → ' + reportLabel(item))
        .join(tx('、', ', ')),
    ),
  ]
}

export function invarianceReport(analysis: AnalysisResult, total: number) {
  const { table, tables } = pub.createTables()
  const { estimator, n } = analysis.result
  const fits = modelFits(analysis)
  const metrics = fitMetrics(estimator)
  const names = levels()
  const levelHeader = tx('约束层级', 'Constraints')
  const parts = [
    ...design(analysis),
    tx('### 模型拟合', '### Model fit'),
    table(
      tx('模型拟合', 'Model fit'),
      [levelHeader, tx('状态', 'Status'), ...metrics.headers],
      fits.map((step) => [
        names[step.level],
        step.proper ? tx('恰当', 'Proper') : tx('不恰当解', 'Improper solution'),
        ...metrics.values(step.fit),
      ]),
    ),
    fits.some(({ fit }) => fit.df === 0) ? justIdentified() : '',
    sampleNote(estimator, n, total),
    estimator === 'ML'
      ? ''
      : tx('报告校正 χ² 和缩放拟合指标。', 'The report shows adjusted χ² and scaled fit indices.'),
    ...released(table, analysis),
  ]
  if (fits.length > 1) {
    parts.push(
      tx('### 相邻层级的差异检验', '### Tests between successive levels'),
      tx(
        '每层在上一层基础上增加约束。ΔCFI、ΔRMSEA 和 ΔSRMR 均为本层减上一层。{0}',
        'Each level adds constraints to the previous one. ΔCFI, ΔRMSEA and ΔSRMR equal the current value minus the previous value.{0}',
        correction(estimator),
      ),
      table(
        tx('相邻层级的差异检验', 'Tests between successive levels'),
        [levelHeader, 'Δχ²', 'Δdf', 'p', 'ΔCFI', 'ΔRMSEA', 'ΔSRMR'],
        fits.slice(1).map(({ level, fit, difference }, i) => {
          const prior = fits[i].fit
          return [
            names[level],
            pub.estimate(difference?.chi ?? NaN),
            difference?.df ?? '—',
            pub.probability(difference?.p ?? NaN),
            pub.estimate(fit.cfi - prior.cfi),
            pub.estimate(fit.rmsea - prior.rmsea),
            pub.estimate(fit.srmr - prior.srmr),
          ]
        }),
      ),
    )
    if (fits.slice(1).some((step) => !Number.isFinite(step.difference?.p)))
      parts.push(
        tx(
          '差异检验栏的破折号表示无法进行有效检验。',
          'A dash in the difference test columns indicates that a valid test was unavailable.',
        ),
      )
  }
  parts.push(...means(table, analysis))
  return { report: parts.filter(Boolean).join('\n\n'), tables }
}
