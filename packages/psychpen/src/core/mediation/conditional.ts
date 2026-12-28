import { tx } from '../../locale.ts'
import { type Bootstrap, center, type Progress, regressions, summary } from './fit.ts'
import { rowSampler } from './sample.ts'

/** @interface */
export type ConditionalJob = Bootstrap & { first: boolean; probes: number[] }

export function conditional(
  { columns, first, probes, B, seed }: ConditionalJob,
  progress?: Progress,
) {
  const [x, m, y, w, ...controls] = columns
  const n = x.length
  const xc = new Float64Array(n),
    mc = new Float64Array(n)
  center(x, xc)
  center(m, mc)
  const interaction = w.map((v, i) => v * (first ? xc[i] : mc[i]))
  const left = regressions([xc, ...(first ? [w, interaction] : []), ...controls, m])
  const right = regressions([xc, mc, ...(first ? [] : [w, interaction]), ...controls, y])
  const a = left.fit() && left.coefficients()
  const b = right.fit() && right.coefficients()
  if (!a || !b || [...a, ...b].some((r) => !r.every(Number.isFinite)))
    throw new Error(
      tx(
        '调节中介拟合失败，请检查共线性、组内样本量与变量是否有变异',
        'Moderated mediation failed. Check collinearity, group sizes and variation',
      ),
    )

  function effects() {
    const u = left.slopes()
    const v = right.slopes()
    const main = first ? u[0] : v[1]
    const modifier = first ? u[2] : v[3]
    const other = first ? v[1] : u[0]
    const slopes = probes.map((level) => main + modifier * level)
    return [modifier * other, v[0], ...slopes, ...slopes.map((s) => s * other)]
  }
  const point = effects()
  const draws = point.map(() => new Float64Array(B))
  const idx = new Uint32Array(n)
  const sample = rowSampler(seed)
  let used = 0
  for (let i = 0; i < B; i++) {
    sample(idx)
    if (left.fit(idx) && right.fit(idx)) {
      const draw = effects()
      if (draw.every(Number.isFinite)) {
        for (let j = 0; j < draws.length; j++) draws[j][used] = draw[j]
        used++
      }
    }
    progress?.(i + 1, B)
  }
  if (used < 0.9 * B)
    throw new Error(
      tx(
        '仅 {0} / {1} 次重抽样可估计，少于 90%。请检查稀疏组别或共线性',
        'Only {0} of {1} bootstrap samples were valid (below 90%). Check sparse groups and collinearity',
        used,
        B,
      ),
    )
  const estimates = point.map((value, i) => summary(value, draws[i].subarray(0, used)))
  return { a, b, used, effects: estimates }
}
