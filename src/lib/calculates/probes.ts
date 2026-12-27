import { mean, std } from '../statistics/base'
import { p2t } from '../statistics/distribution'
import type { LinearRegressionStandard } from '../statistics/regression/linear'
import { table } from './analysisResult'

const display = (x: number) => String(Number(x.toPrecision(7)))
const limits = (data: number[]) => [
  data.reduce((a, b) => Math.min(a, b), Infinity),
  data.reduce((a, b) => Math.max(a, b), -Infinity),
]

export function probePoints(data: number[], points?: string) {
  const avg = mean(data),
    sd = std(data)
  if (!(sd > 0)) throw new Error('调节变量没有变异')
  const [low, high] = limits(data)
  const tokens =
    points
      ?.trim()
      .split(/[,，、\s]+/)
      .filter(Boolean) ?? []
  if (
    (points?.trim() && !tokens.length) ||
    tokens.length > 10 ||
    tokens.some(
      (v) => !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v) || !Number.isFinite(Number(v)),
    )
  )
    throw new Error('请用逗号分隔 1 至 10 个有效的 W 取值')
  const raw = tokens.length ? [...new Set(tokens.map(Number))] : [avg - sd, avg, avg + sd]
  return raw.map((value, i) => {
    const title = tokens.length
      ? 'W = ' + display(value)
      : ['M − 1 SD', 'M', 'M + 1 SD'][i] + ' (' + display(value) + ')'
    return { name: title + (value < low || value > high ? '（外推）' : ''), value }
  })
}

// 在以均值为原点的 W 尺度求 B(W)² − t² Var(B(W)) = 0，避免直接相减损失小根。
export function johnsonNeyman(model: LinearRegressionStandard, data: number[], index: number) {
  const avg = mean(data),
    [low, high] = limits(data)
  const scale = Math.max(avg - low, high - avg)
  const cov = model.slopeCovariance,
    j = index + 2
  const x = model.coefficients[index + 1],
    interaction = model.coefficients[j + 1] * scale
  const critical = p2t(0.05, model.dfE) ** 2
  const a = interaction ** 2 - critical * cov[j][j] * scale ** 2
  const b = 2 * (x * interaction - critical * cov[index][j] * scale)
  const c = x ** 2 - critical * cov[index][index]
  if (!(model.SSe > 0) || !(scale > 0) || ![a, b, c].every(Number.isFinite)) return undefined
  const roots: number[] = []
  if (a === 0) {
    if (b !== 0) roots.push(-c / b)
  } else {
    const delta = b * b - 4 * a * c
    if (delta === 0) roots.push(-b / (2 * a))
    if (delta > 0) {
      const q = -0.5 * (b + (b >= 0 ? 1 : -1) * Math.sqrt(delta))
      roots.push(q / a, c / q)
    }
  }
  const borders = roots
    .map((r) => avg + r * scale)
    .filter(Number.isFinite)
    .toSorted((p, q) => p - q)
  const cuts = [low, ...new Set(borders.filter((r) => r > low && r < high)), high]
  const sections = cuts.slice(1).map((end, i) => {
    const start = cuts[i],
      m = (start - avg + (end - avg)) / (2 * scale)
    const significant = (a * m + b) * m + c > 0
    return { start, end, significant, slope: x + interaction * m }
  })
  const report = [
    '### Johnson–Neyman 显著区间',
    `W 原始观测范围为 [${display(low)}, ${display(high)}]。按残差自由度 ${model.dfE} 计算双侧逐点检验，α = .05，未校正多重比较。`,
    borders.length
      ? '临界值为 ' +
        borders.map((r) => display(r) + (r < low || r > high ? '（外推）' : '')).join('、') +
        '。临界点本身 p = .05。'
      : '没有孤立的临界点。',
    table(
      ['W 下界', 'W 上界', '区间内 X 的简单斜率'],
      sections.map((s) => [
        display(s.start),
        display(s.end),
        s.significant ? (s.slope > 0 ? '显著为正' : '显著为负') : '未达显著',
      ]),
    ),
    '仅展示观测范围内的区间。区间划分描述各点的简单斜率，调节效应仍以交互项检验为准。',
  ].join('\n\n')
  return { borders, sections, report }
}
