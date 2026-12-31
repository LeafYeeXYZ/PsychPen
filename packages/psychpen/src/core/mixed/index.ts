import { tx } from '../../locale.ts'
import { f2p } from '../distribution/f.ts'
import { p2t, t2p } from '../distribution/t.ts'
import { dot, matrix, multiply, quad, spd, transpose, type Matrix } from '../matrix.ts'
import { prepare, sequence, type Design, type MixedInput } from './design.ts'
import { estimate } from './estimate.ts'
import { residuals, type Fit } from './profile.ts'
export type { MixedInput } from './design.ts'

function coefficients(
  { terms, offset, y, spread, p, n, df, d }: Design,
  fit: Fit,
  residualVariance: number,
) {
  const { beta, inverse } = fit
  const transform = matrix(p, p, (i, j) =>
    !j ? Number(i === 0) : (i === 0 ? -terms[j - 1].mean : Number(i === j)) / terms[j - 1].sd,
  )
  const adjusted = Array.from(offset, (v, i) => v + spread * beta[i])
  const values = transform.map((row, i) => dot(row, adjusted) * y.sd + (i ? 0 : y.mean))
  const factor = residualVariance * (d / (n - p))
  const vcov = multiply(multiply(transform, inverse), transpose(transform)).map((row) =>
    row.map((v) => v * factor),
  )
  const fixed = values.map((v, i) => {
    const se = Math.sqrt(vcov[i][i]),
      t = v / se,
      half = p2t(0.05, df[i]) * se
    if (!(se > 0 && Number.isFinite(t)))
      throw new Error(
        tx(
          '固定效应标准误无法估计，请检查数据与共线性',
          'Fixed-effect standard errors are unavailable. Check the data and collinearity',
        ),
      )
    return [v, se, df[i], t, t2p(t, df[i]), v - half, v + half]
  })
  return { fixed, values, vcov }
}

function blockTests(blocks: number[], df: number[], values: number[], vcov: Matrix) {
  return [...new Set(blocks)].map((id) => {
    const idx = blocks.flatMap((v, i) => (id === v ? [i + 1] : []))
    const k = idx.length,
      d = df[idx[0]]
    if (idx.some((i) => df[i] !== d)) return [k, NaN, NaN, NaN]
    const cov = idx.map((i) => idx.map((j) => vcov[i][j]))
    const f =
      quad(
        idx.map((i) => values[i]),
        spd(cov).inverse,
      ) / k
    return [k, d, f, f2p(f, k, d)]
  })
}

/**
 * Fit a linear mixed model with random intercepts and an optional random slope.
 * `fixed` lists coefficients starting with the intercept. Each row of `means` gives a prediction and its standard error.
 *
 * 拟合含随机截距的线性混合模型，可加入随机斜率。
 * `fixed` 从截距开始列出各项系数。`means` 每行给出一个预测值及其标准误。
 *
 * @param input - Aligned response, group IDs and design columns with model settings. Number groups consecutively from 0.
 *
 * 按行对齐的因变量、组别编号、设计矩阵各列以及模型设置。组别从 0 开始连续编号。
 * @param progress - Receives a message before fitting the null model and before estimating model parameters.
 *
 * 在拟合零模型和估计模型参数前分别接收提示。
 */
export function mixedModel(
  input: MixedInput,
  progress?: (
    /**
     * Current fitting stage.
     *
     * 当前的拟合阶段。
     */
    message: string,
  ) => void,
) {
  const { fixed, method, ids, outcome, time, slope, predictions, blocks } = input
  const groups = sequence(input)
  const data = prepare(input, groups)
  const { n, p, d, y } = data
  const same = !fixed.length && !time && !slope
  progress?.(tx('拟合随机截距零模型', 'Fitting the random-intercept null model'))
  const base = estimate(
    same ? data : prepare({ outcome, ids, method, fixed: [], blocks: [] }, groups),
  )
  const b = base.interceptVar,
    e = base.sigma2
  progress?.(tx('估计固定效应与方差成分', 'Estimating fixed effects and variance components'))
  const model = same ? base : estimate(data, Math.sqrt(base.fit.g00))
  const { fit } = model
  const { order, begin, count } = groups
  let even = !!time
  if (time)
    for (let i = 0; i < count && even; i++)
      for (let j = begin[i] + 1; j < begin[i + 1]; j++)
        if ((time[order[j]] - time[order[j - 1]]) % 2 !== 0) even = false
  const params = p + 1 + (slope ? 3 : 1) + Number(!!time)
  const ll = -0.5 * (data.constant + d * fit.value)
  const { extreme, maximum } = residuals(data, fit)
  const result = coefficients(data, fit, model.sigma2)
  const means: Matrix = []
  if (predictions)
    for (let i = 0; i < predictions.length; i += p) {
      const row = predictions.slice(i, i + p)
      means.push([dot(row, result.values), Math.sqrt(Math.max(0, quad(row, result.vcov)))])
    }
  return {
    baseline: [b, e, base.fit.g00 / (1 + base.fit.g00)],
    components: [
      model.interceptVar,
      model.sigma2,
      model.slope,
      model.covariance,
      model.correlation,
      time ? (even ? Math.abs(fit.rho) : fit.rho) : NaN,
    ],
    fit: [
      ll,
      -2 * ll + 2 * params,
      -2 * ll + Math.log(d) * params,
      extreme,
      maximum,
      Number(model.unreliable),
      y.sd ** 2 * (n / (n - 1)),
    ],
    even,
    fixed: result.fixed,
    tests: blockTests(blocks, data.df, result.values, result.vcov),
    means,
  }
}
