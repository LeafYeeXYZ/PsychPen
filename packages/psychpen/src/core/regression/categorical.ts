import type { Checkpoint } from '../qr.ts'
import { coefficientTest, design, likelihood, sigmoid, unstable } from './logitBase.ts'
import { contrast, newton, type Evaluation } from './newton.ts'

// 每个块都是对称的 w x xᵀ，只累加下三角。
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
  const initial = new Float64Array(d),
    x = new Float64Array(p)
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
      // 相邻阈值之差与预测量无关。按频数一次计入损失、得分和信息矩阵。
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
        // P = σ(hi) σ(−lo) (1 − exp(lo − hi))，避免在尾部相减两个近似相同的概率。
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
        outer(info, d, 0, 0, x, high + low)
      }
      return loss
    },
    pause,
  )
  // 每个等级的概率关于线性预测量单调或单峰，区间最小值在端点。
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
  const initial = new Float64Array(d),
    x = new Float64Array(p),
    prob = new Float64Array(k)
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
        // 水平 0 的线性预测量恒为 0，一起参加 log-sum-exp。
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
          for (let h = 0; h <= j; h++) {
            outer(info, d, j * p, h * p, x, prob[j] * (Number(j === h) - prob[h]))
          }
        }
      }
      // Cholesky 只读全矩阵的下三角，非对角块在这里补全一次。
      for (let j = 1; j < k; j++)
        for (let h = 0; h < j; h++) {
          const start = j * p * d + h * p
          for (let r = 1; r < p; r++)
            for (let c = 0; c < r; c++) info[start + c * d + r] = info[start + r * d + c]
        }
      return loss
    },
    pause,
  )
  if (!(minimum >= 1e-12)) throw new Error(unstable())
  return fit
}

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
    // 还原原始量纲。有序模型的阈值与多项模型的截距平移方向相反。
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
