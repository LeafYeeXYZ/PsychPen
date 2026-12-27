import type { DataRow } from '../../types'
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
import script from './r/mixed.R?raw'
import { runR } from './r/runtime'
import { reportLabel } from './reportLabel'

type Design = ReturnType<typeof multilevelDesign> | ReturnType<typeof longitudinalDesign>

async function fitModel(base: Design, method: 'ML' | 'REML', signal: AbortSignal) {
  const { terms, outcome, ids, random, visit, ar1, trajectory } = base
  const labels = [...new Set(terms.map((t) => t.block))]
  const result = await runR(
    {
      script,
      dependency: 'nlme',
      columns: [outcome, ids, random?.values ?? ids, visit ?? ids, ...terms.map((t) => t.values)],
      params: {
        estimator: method,
        hasSlope: Boolean(random),
        ar1,
        draw: Boolean(trajectory),
        predictions: trajectory?.predictions ?? [0],
        blocks: terms.length ? terms.map((t) => labels.indexOf(t.block)) : [0],
      },
      failure: '混合模型拟合失败，请检查共线性、组内变异及样本量，或简化随机效应和残差结构',
    },
    signal,
  )
  if (result.has('problem')) {
    const code = result.row('problem')[0]
    if (code === 1)
      throw new Error('设计矩阵不满秩，请检查共线性、恒定预测变量或缺失的组别与时点组合')
    if (code === 2) throw new Error('固定效应完全预测了因变量，无法估计随机效应')
    throw new Error('有效自由度不足，请增加 ID 或观测次数，或减少参数')
  }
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
  const [b0, e0, icc] = result.row('baseline')
  const [b, e, slope, covariance, corr, phi] = result.row('components')
  const [ll, aic, bic, extreme, maximum, unreliable, variance] = result.row('fit')
  const size = counts.toSorted((left, right) => left - right)
  const singles = counts.filter((n) => n === 1).length
  const id = reportLabel(long ? opt.subject : opt.cluster)
  const heading = long ? '线性混合效应模型（LMM）' : '多层线性模型（HLM）'
  const messages = [
    `## ${heading}`,
    `因变量为 ${reportLabel(y)}，按 ${id} 识别${long ? '被试' : '二层单元'}。${sampleSize(data.length, rows.length)}共 ${counts.length} 个 ID，每个 ID 有 ${size[0]} 至 ${size[size.length - 1]} 条观测，其中 ${singles} 个只有一次观测。`,
    `webR · nlme，${method}。随机截距${random ? '与随机斜率（' + random.name + '）允许相关' : ''}，${ar1 ? '组内残差采用 AR(1)，按实际整数时间差计算相关' : '给定随机效应后，残差独立同方差'}。${base.description}${base.note}`,
    '### 零模型与方差成分',
    `在同一份有效样本上拟合独立残差的随机截距零模型。组间方差为 ${coefficient(b0)}，组内方差为 ${coefficient(e0)}，ICC = ${stat(icc)}。`,
    table(
      ['成分', '估计值'],
      [
        ['随机截距方差', coefficient(b)],
        ...(random
          ? [
              ['随机斜率方差', coefficient(slope)],
              ['截距与斜率协方差', coefficient(covariance)],
              ['截距与斜率相关', stat(corr)],
            ]
          : []),
        ['残差方差', coefficient(e)],
        ...(ar1 ? [['AR(1) 系数', stat(phi)]] : []),
      ],
    ),
    '### 固定效应',
    table(
      ['参数', 'B', 'SE', 'df', 't', 'p', '95% CI'],
      result
        .matrix('fixed')
        .map(([v, se, df, t, p, lo, hi], i) => [
          i ? terms[i - 1].name : '截距',
          coefficient(v),
          coefficient(se),
          df,
          stat(t),
          probability(p),
          interval(lo, hi),
        ]),
    ),
    '使用 nlme 的近似分母自由度和双侧 t 检验。' +
      (method === 'ML' ? 'ML 固定效应标准误按 nlme 默认方式调整残差尺度。' : ''),
  ]
  if (result.has('tests') && result.matrix('tests').some(([df]) => df > 1)) {
    messages.push(
      '### 固定效应联合检验',
      table(
        ['效应', '分子 df', '分母 df', 'F', 'p'],
        result
          .matrix('tests')
          .map(([n, d, f, p], i) => [
            labels[i],
            n,
            Number.isFinite(d) ? d : '—',
            stat(f),
            probability(p),
          ]),
      ),
      '联合检验同一项的全部系数是否为零。存在交互时，主效应对应其他交互变量的参照水平或零点。',
    )
  }
  const warnings = []
  if (counts.length < 20) warnings.push('ID 数较少，方差成分与自由度近似可能不稳定')
  if (unreliable) warnings.push('方差参数的近似协方差矩阵不可用')
  if (
    b < variance * 1e-6 ||
    (random && (slope < variance * 1e-8 || Math.abs(corr) > 0.99)) ||
    Math.abs(phi) > 0.99
  )
    warnings.push('方差或相关接近边界，请检查量尺并尝试简化随机结构')
  messages.push(
    '### 拟合与诊断',
    `${method === 'REML' ? '限制对数似然' : '对数似然'} = ${stat(ll)}，AIC = ${stat(aic)}，BIC = ${stat(bic)}。在相同记录上比较不同固定效应时请使用 ML。`,
    `规范化条件残差的绝对值最大为 ${stat(maximum)}，超过 3 的有 ${extreme} 条。`,
  )
  if (warnings.length) messages.push('> ' + warnings.join('。') + '。')
  if (!long || !trajectory) return { report: messages.join('\n\n'), chart: undefined }
  const means = result.matrix('means')
  const { grid } = trajectory
  const fitted = levels.map((name, i) => ({
    name,
    data: grid.map((x, j): [number, number] => [x, means[i * grid.length + j][0]]),
  }))
  messages.push(
    '### 固定效应预测轨迹',
    '将随机效应置零，协变量取有效记录的均值。时间取各组共同的绘图网格，最多列出 40 个观测时点。未观测到的组合属于模型推算。',
    table(
      ['组别', reportLabel(opt.time), '预测均值', 'SE'],
      means.map(([m, se], i) => [
        reportLabel(levels[Math.floor(i / grid.length)]),
        grid[i % grid.length],
        coefficient(m),
        coefficient(se),
      ]),
    ),
  )
  const chart: ReportChart = { title: '预测轨迹', x: opt.time, y, series: fitted }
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
  if (!chart) throw new Error('缺少追踪预测结果')
  return { report, chart }
}
