import type { DataRow } from '../../types'
import { tx } from '../locale'
import {
  coefficient,
  interval,
  probability,
  sampleSize,
  stat,
  table,
  type ReportChart,
} from './analysisResult'
import {
  longitudinalDesign,
  multilevelDesign,
  type LongitudinalOptions,
  type MultilevelOptions,
} from './mixedDesign'
import { reportLabel } from './reportLabel'
import { runMixed } from './runMixed'

type Design = ReturnType<typeof multilevelDesign> | ReturnType<typeof longitudinalDesign>

async function fitModel(base: Design, method: 'ML' | 'REML', signal: AbortSignal) {
  const { terms, outcome, ids, random, visit, ar1, trajectory } = base
  const labels = [...new Set(terms.map((t) => t.block))]
  const result = await runMixed(
    {
      outcome: Float64Array.from(outcome),
      ids: Uint32Array.from(ids),
      fixed: terms.map((t) => Float64Array.from(t.values)),
      slope: random ? Float64Array.from(random.values) : undefined,
      time: ar1 && visit ? Float64Array.from(visit) : undefined,
      method,
      predictions: trajectory?.predictions,
      blocks: terms.map((t) => labels.indexOf(t.block)),
    },
    signal,
  )
  return { result, labels }
}

async function mixedReport(
  rows: DataRow[],
  opt: MultilevelOptions | LongitudinalOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { y, method = 'REML' } = opt
  const long = 'subject' in opt
  const base = long ? longitudinalDesign(rows, opt) : multilevelDesign(rows, opt)
  const { data, counts, terms, random, ar1, levels, trajectory } = base
  const { result, labels } = await fitModel(base, method, signal)
  const [b0, e0, icc] = result.baseline
  const [b, e, slope, covariance, corr, phi] = result.components
  const [ll, aic, bic, extreme, maximum, unreliable, variance] = result.fit
  const size = counts.toSorted((left, right) => left - right)
  const singles = counts.filter((n) => n === 1).length
  const id = reportLabel(long ? opt.subject : opt.cluster)
  const heading = long
    ? tx('线性混合效应模型（LMM）', 'Linear mixed model (LMM)')
    : tx('多层线性模型（HLM）', 'Multilevel linear model (HLM)')
  const messages = [
    `## ${heading}`,
    tx(
      '因变量为 {0}，按 {1} 识别{2}。{3}共 {4} 个 ID，每个 ID 有 {5} 至 {6} 条观测。{7}',
      'Outcome: {0}. {1} identifies {2}. {3}IDs: {4}, with {5} to {6} observations per ID.{7}',
      reportLabel(y),
      id,
      long ? tx('被试', 'participants') : tx('二层单元', 'level-2 units'),
      sampleSize(data.length, rows.length),
      counts.length,
      size[0],
      size[size.length - 1],
      singles ? tx('其中 {0} 个只有一次观测。', ' IDs with one observation: {0}.', singles) : '',
    ),
    tx(
      '采用 {0} 估计。随机截距{1}，{2}。{3}{4}',
      'Estimator: {0}. Random intercept{1}. {2}. {3}{4}',
      method,
      random
        ? tx('与随机斜率（{0}）允许相关', ' correlated with the random slope for {0}', random.name)
        : '',
      ar1
        ? tx(
            '组内残差采用 AR(1)，按实际整数时间差计算相关',
            'Within-ID AR(1) correlations use actual integer time gaps',
          )
        : tx(
            '给定随机效应后，残差独立同方差',
            'Residuals are independent with constant variance conditional on the random effects',
          ),
      base.description,
      base.note,
    ),
    tx('### 零模型与方差成分', '### Null model and variance components'),
    terms.length || random || ar1
      ? tx(
          '同一样本的随机截距零模型（独立残差）中，组间方差为 {0}，组内方差为 {1}，ICC = {2}。',
          'Null model with independent residuals on the same cases. Between-ID variance = {0}, within-ID variance = {1}, ICC = {2}.',
          coefficient(b0),
          coefficient(e0),
          stat(icc),
        )
      : 'ICC = ' + stat(icc),
    table(
      [tx('成分', 'Component'), tx('估计值', 'Estimate')],
      [
        [tx('随机截距方差', 'Random intercept variance'), coefficient(b)],
        ...(random
          ? [
              [tx('随机斜率方差', 'Random slope variance'), coefficient(slope)],
              [tx('截距与斜率协方差', 'Intercept–slope covariance'), coefficient(covariance)],
              [tx('截距与斜率相关', 'Intercept–slope correlation'), stat(corr)],
            ]
          : []),
        [tx('残差方差', 'Residual variance'), coefficient(e)],
        ...(ar1 ? [[tx('AR(1) 系数', 'AR(1) coefficient'), stat(phi)]] : []),
      ],
    ),
    tx('### 固定效应', '### Fixed effects'),
    table(
      [tx('参数', 'Parameter'), 'B', 'SE', 'df', 't', 'p', '95% CI'],
      result.fixed.map(([v, se, df, t, p, lo, hi], i) => [
        i ? terms[i - 1].name : tx('截距', 'Intercept'),
        coefficient(v),
        coefficient(se),
        df,
        stat(t),
        probability(p),
        interval(lo, hi),
      ]),
    ),
    tx(
      '按组内与组间变异分层近似分母自由度，使用双侧 t 检验。{0}',
      'Two-tailed t tests use denominator degrees of freedom approximated from within- and between-group variation.{0}',
      method === 'ML'
        ? tx(
            'ML 固定效应标准误按 n / (n − p) 调整残差方差。',
            ' ML fixed-effect SEs use residual variance adjusted by n / (n − p).',
          )
        : '',
    ),
  ]
  if (result.tests.some(([df]) => df > 1)) {
    messages.push(
      tx('### 固定效应联合检验', '### Joint tests of fixed effects'),
      table(
        [
          tx('效应', 'Effect'),
          tx('分子 df', 'Numerator df'),
          tx('分母 df', 'Denominator df'),
          'F',
          'p',
        ],
        result.tests.map(([n, d, f, p], i) => [
          labels[i],
          n,
          Number.isFinite(d) ? d : '—',
          stat(f),
          probability(p),
        ]),
      ),
      tx(
        '联合检验同一项的全部系数是否为零。',
        'Each test evaluates whether all coefficients for one term are zero.',
      ),
    )
  }
  const warnings = []
  if (counts.length < 20)
    warnings.push(
      tx(
        'ID 数较少，方差成分与自由度近似可能不稳定',
        'Few IDs make variance estimates and approximate degrees of freedom unstable',
      ),
    )
  if (result.even)
    warnings.push(
      tx(
        '被试内时间差均为偶数，AR(1) 系数无法辨别正负，表中只给出绝对值',
        'All within-participant time gaps are even. Only the absolute AR(1) coefficient is identifiable',
      ),
    )
  if (unreliable)
    warnings.push(
      tx(
        '方差参数位于边界或似然曲率不足，估计可能不稳定',
        'A boundary variance or weak likelihood curvature makes estimates unstable',
      ),
    )
  if (
    b < variance * 1e-6 ||
    (random && (slope < variance * 1e-8 || Math.abs(corr) > 0.99)) ||
    Math.abs(phi) > 0.99
  )
    warnings.push(
      tx(
        '方差或相关接近边界，请检查量尺并尝试简化随机结构',
        'Variance or correlation is near a boundary. Check scaling or simplify the random effects',
      ),
    )
  messages.push(
    tx('### 拟合与诊断', '### Fit and diagnostics'),
    tx(
      '{0} = {1}，AIC = {2}，BIC = {3}。',
      '{0} = {1}, AIC = {2}, BIC = {3}.',
      method === 'REML'
        ? tx('限制对数似然', 'Restricted log-likelihood')
        : tx('对数似然', 'Log-likelihood'),
      stat(ll),
      stat(aic),
      stat(bic),
    ),
    tx(
      '规范化条件残差的绝对值最大为 {0}，超过 3 的有 {1} 条。',
      'Maximum absolute normalized conditional residual: {0}. Count above 3: {1}.',
      stat(maximum),
      extreme,
    ),
  )
  if (warnings.length) messages.push(tx('> {0}。', '> {0}.', warnings.join(tx('。', '. '))))
  if (!long || !trajectory) return { report: messages.join('\n\n'), chart: undefined }
  const means = result.means
  const { grid } = trajectory
  const fitted = levels.map((name, i) => ({
    name,
    data: grid.map((x, j): [number, number] => [x, means[i * grid.length + j][0]]),
  }))
  messages.push(
    tx('### 固定效应预测轨迹', '### Predicted trajectories from fixed effects'),
    tx(
      '将随机效应置零，协变量取有效记录的均值。时间取各组共同的绘图网格，最多列出 40 个观测时点。未观测到的组合属于模型推算。',
      'Random effects are zero and covariates are at their sample means. Predictions share a grid of up to 40 observed time points across groups, including unobserved combinations.',
    ),
    table(
      [tx('组别', 'Group'), reportLabel(opt.time), tx('预测均值', 'Predicted mean'), 'SE'],
      means.map(([m, se], i) => [
        reportLabel(levels[Math.floor(i / grid.length)]),
        grid[i % grid.length],
        coefficient(m),
        coefficient(se),
      ]),
    ),
  )
  const chart: ReportChart = {
    title: tx('预测轨迹', 'Predicted trajectory'),
    x: opt.time,
    y,
    series: fitted,
  }
  return { report: messages.join('\n\n'), chart }
}

export async function multilevelReport(
  rows: DataRow[],
  opt: MultilevelOptions,
  signal: AbortSignal,
) {
  return (await mixedReport(rows, opt, signal)).report
}

export async function longitudinalReport(
  rows: DataRow[],
  opt: LongitudinalOptions,
  signal: AbortSignal,
) {
  const { report, chart } = await mixedReport(rows, opt, signal)
  if (!chart) throw new Error(tx('缺少追踪预测结果', 'Missing predicted trajectory.'))
  return { report, chart }
}
