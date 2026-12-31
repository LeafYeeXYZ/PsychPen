import { logitKernel } from '../kernels.ts'
import type { Checkpoint } from '../qr.ts'
import { wasm } from '../wasm.ts'
import { coefficientTest, design, likelihood, sigmoid, unstable } from './logitBase.ts'
import { contrast, newton, type Evaluation } from './newton.ts'

// The ordinal model updates one predictor block, multinomial models update all category pairs.
function workspace(n: number, p: number, d: number, k = 0) {
  if ((!k && p < 5) || n * (k ? d : p) ** 2 < 100_000) return
  const w = wasm(logitKernel, (d * d + p + k) * 8, 'logitOuter')
  if (!w) return
  const info = new Float64Array(w.memory.buffer, w.base, d * d)
  const x = new Float64Array(w.memory.buffer, w.base + info.byteLength, p)
  const prob = new Float64Array(w.memory.buffer, x.byteOffset + x.byteLength, k)
  return {
    info,
    x,
    prob,
    add: (weight = 0) => w.logitOuter(w.base, x.byteOffset, prob.byteOffset, p, d, k, weight),
  }
}

// Each wxxᵀ block is symmetric, so only its lower triangle needs updating.
function outer(info: Float64Array, d: number, j: number, k: number, x: Float64Array, w: number) {
  for (let r = 0; r < x.length; r++) {
    const a = w * x[r],
      start = (j + r) * d + k
    for (let c = 0; c <= r; c++) info[start + c] += a * x[c]
  }
}

async function ordinal(y: number[], columns: Float64Array[], counts: number[], pause: Checkpoint) {
  const p = columns.length,
    d = p + counts.length - 1
  const work = workspace(y.length, p, d)
  const initial = new Float64Array(d),
    x = work?.x ?? new Float64Array(p)
  let cumulative = 0
  for (let j = 0; j < counts.length - 1; j++) {
    cumulative += counts[j]
    initial[p + j] = Math.log(cumulative / (y.length - cumulative))
  }
  let etaMin = 0,
    etaMax = 0
  const batch = Math.max(1, Math.min(1024, Math.floor(3e5 / (p * p))))
  const fit = await newton(
    initial,
    async ({ b, score, info }: Evaluation) => {
      let loss = 0,
        correction = 0
      // Threshold gaps are independent of the predictors, so aggregate their terms by category.
      for (let h = p + 1; h < d; h++) {
        const l = h - 1,
          gap = b[h] - b[l]
        if (!(gap > 0)) return Infinity
        const count = counts[h - p],
          t = 1 / Math.expm1(gap),
          w = count * t * (1 + t)
        loss -= count * Math.log(-Math.expm1(-gap))
        score[h] += count * t
        score[l] -= count * t
        info[h * d + h] += w
        info[l * d + l] += w
        info[h * d + l] -= w
      }
      etaMin = Infinity
      etaMax = -Infinity
      for (let i = 0; i < y.length; i++) {
        if (i % batch === 0) await pause()
        let eta = 0
        for (let j = 0; j < p; j++) {
          x[j] = columns[j][i]
          eta += x[j] * b[j]
        }
        etaMin = Math.min(etaMin, eta)
        etaMax = Math.max(etaMax, eta)
        const h = p + y[i],
          l = h - 1
        const hi = h < d ? b[h] - eta : Infinity,
          lo = l >= p ? b[l] - eta : -Infinity
        // Factor P as σ(hi) σ(−lo) (1 − exp(lo − hi)) to avoid cancellation in the tails.
        const eHi = Math.exp(-Math.abs(hi)),
          eLo = Math.exp(-Math.abs(lo))
        const term =
          Math.max(0, -hi) + Math.log1p(eHi) + Math.max(0, lo) + Math.log1p(eLo) - correction
        const next = loss + term
        correction = next - loss - term
        loss = next
        const right = sigmoid(-hi, eHi),
          left = sigmoid(lo, eLo)
        const high = right * (1 - right),
          low = left * (1 - left)
        if (h < d) {
          score[h] += right
          info[h * d + h] += high
        }
        if (l >= p) {
          score[l] -= left
          info[l * d + l] += low
        }
        for (let j = 0; j < p; j++) {
          score[j] += (left - right) * x[j]
          if (h < d) info[h * d + j] -= high * x[j]
          if (l >= p) info[l * d + j] -= low * x[j]
        }
        if (work) work.add(high + low)
        else outer(info, d, 0, 0, x, high + low)
      }
      return loss
    },
    pause,
    work?.info,
  )
  // Each category probability is monotone or unimodal in eta, so its minimum is at an endpoint.
  for (const eta of [etaMin, etaMax]) {
    for (let h = p; h <= d; h++) {
      const hi = h < d ? fit.b[h] - eta : Infinity,
        lo = h > p ? fit.b[h - 1] - eta : -Infinity
      if (!(sigmoid(hi) * sigmoid(-lo) * -Math.expm1(lo - hi) >= 1e-12)) throw new Error(unstable())
    }
  }
  return fit
}

async function multinomial(
  y: number[],
  columns: Float64Array[],
  counts: number[],
  pause: Checkpoint,
) {
  const p = columns.length + 1,
    k = counts.length - 1,
    d = p * k
  const work = workspace(y.length, p, d, k)
  const initial = new Float64Array(d),
    x = work?.x ?? new Float64Array(p),
    prob = work?.prob ?? new Float64Array(k)
  x[0] = 1
  for (let j = 0; j < k; j++) initial[j * p] = Math.log(counts[j + 1] / counts[0])
  const batch = Math.max(1, Math.min(1024, Math.floor(3e5 / (d * d))))
  let minimum = 1
  const fit = await newton(
    initial,
    async ({ b, score, info }) => {
      let loss = 0,
        correction = 0
      minimum = 1
      for (let i = 0; i < y.length; i++) {
        if (i % batch === 0) await pause()
        for (let j = 1; j < p; j++) x[j] = columns[j - 1][i]
        // Include the reference category with logit zero in the log-sum-exp.
        let max = 0
        for (let j = 0; j < k; j++) {
          let eta = 0
          for (let r = 0; r < p; r++) eta += b[j * p + r] * x[r]
          max = Math.max(max, eta)
          prob[j] = eta
        }
        const observed = y[i] - 1
        const value = observed < 0 ? 0 : prob[observed]
        const base = Math.exp(-max)
        let sum = base
        for (let j = 0; j < k; j++) {
          prob[j] = Math.exp(prob[j] - max)
          sum += prob[j]
        }
        const term = max - value + Math.log(sum) - correction
        const next = loss + term
        correction = next - loss - term
        loss = next
        minimum = Math.min(minimum, base / sum)
        for (let j = 0; j < k; j++) {
          prob[j] /= sum
          minimum = Math.min(minimum, prob[j])
          const residual = Number(observed === j) - prob[j]
          for (let r = 0; r < p; r++) score[j * p + r] += x[r] * residual
          if (!work) {
            for (let h = 0; h <= j; h++) {
              outer(info, d, j * p, h * p, x, prob[j] * (Number(j === h) - prob[h]))
            }
          }
        }
        work?.add()
      }
      // Cholesky needs complete off-diagonal blocks below the main diagonal.
      for (let j = 1; j < k; j++)
        for (let h = 0; h < j; h++) {
          const start = j * p * d + h * p
          for (let r = 1; r < p; r++)
            for (let c = 0; c < r; c++) info[start + c * d + r] = info[start + r * d + c]
        }
      return loss
    },
    pause,
    work?.info,
  )
  if (!(minimum >= 1e-12)) throw new Error(unstable())
  return fit
}

/**
 * Fit a proportional odds or multinomial logistic regression to integer-coded outcomes.
 *
 * 对用整数编码的因变量拟合比例优势模型或多项逻辑回归。
 *
 * @param y - Outcome codes from 0 to `levels - 1`, in category order.
 *
 * 因变量按类别顺序从 0 到 `levels - 1` 连续编码。
 *
 * @param predictors - One column per predictor, aligned with `y`. Omit the intercept.
 *
 * 每个自变量一列，行序与 `y` 一致，省略截距列。
 *
 * @param levels - Number of observed outcome categories.
 *
 * 因变量实际观测到的类别数。
 *
 * @param ordered - Use proportional odds for ordered categories. Otherwise fit a multinomial
 * model with category 0 as the baseline.
 *
 * 为真时按有序类别拟合比例优势模型，否则拟合以类别 0 为参照的多项逻辑回归。
 *
 * @param pause - Callback awaited periodically during fitting.
 *
 * 拟合过程中定期调用并等待完成的回调函数。
 *
 * @returns Coefficient tests in `test`. The `likelihood` array contains the likelihood-ratio χ²,
 * degrees of freedom, AIC and BIC in that order.
 *
 * `test` 给出系数检验，`likelihood` 依次给出似然比 χ²、自由度、AIC 和 BIC。
 */
export async function categoricalLogit(
  y: number[],
  predictors: number[][],
  levels: number,
  ordered: boolean,
  pause: Checkpoint,
) {
  const { columns, offsets, scales } = await design(predictors, pause)
  const counts = Array<number>(levels).fill(0)
  for (const c of y) counts[c]++
  const { b, info, deviance } = await (ordered ? ordinal : multinomial)(y, columns, counts, pause)
  const p = columns.length
  const test: number[][] = []
  const c = new Float64Array(b.length)
  for (let i = 0; i < b.length; i++) {
    if (i % 16 === 0) await pause()
    c.fill(0)
    let level = 1
    // Undoing centering shifts ordinal thresholds and multinomial intercepts in opposite directions.
    if (ordered) {
      if (i < p) c[i] = 1 / scales[i]
      else {
        c[i] = 1
        c.set(offsets)
      }
    } else {
      level = 1 + Math.floor(i / (p + 1))
      const j = i % (p + 1)
      if (j) c[i] = 1 / scales[j - 1]
      else {
        c[i] = 1
        for (let r = 0; r < p; r++) c[i + r + 1] = -offsets[r]
      }
    }
    test.push(coefficientTest(level, ...contrast(info, b, c)))
  }
  return { test, likelihood: likelihood(counts, deviance, b.length), prediction: undefined }
}
