import { mixedKernel } from '../kernels.ts'
import { wasm } from '../wasm.ts'
import type { Design } from './design.ts'

export function mixedWorkspace(data: Design) {
  const {
    n,
    columns,
    groups: { order, begin, count },
    random,
    time,
  } = data
  const m = columns.length
  if (time ? n * m < 1800 : n * m < 3000 || count * m * m < 1000) return
  const stride = 3 + (random ? 2 * m : m)
  const width = m + Number(!!random) + Number(!!time)
  // Cross-products, information, reduction block, current row, then per-group statistics.
  const offset = 3 * m * m + m
  const groups = offset + count * stride
  const starts = groups + (time ? count * (2 * m + 3) : 0)
  const size = starts + count + 1 + width * n
  if (size > 8_388_608) return
  const w = wasm(mixedKernel, size * 8, 'mixedCross', 'mixedProfile')
  if (!w) return
  const x = new Float64Array(w.memory.buffer, w.base, size)
  const local = x.subarray(offset, groups)
  const cross = x.subarray(0, m * m)
  const info = x.subarray(m * m, 2 * m * m)
  const flags = Number(!!random) + 2 * Number(!!time)
  x.set(begin, starts)
  // Pack the design once in group and time order for every optimizer iteration.
  for (let k = 0, at = starts + count + 1; k < n; k++) {
    const i = order[k]
    for (let j = 0; j < m; j++) x[at++] = columns[j][i]
    if (random) x[at++] = random.x[i]
    if (time) x[at++] = time[i]
  }
  const rows = (matrix: Float64Array) => {
    const result: number[][] = []
    for (let i = 0; i < m; i++) {
      const row = Array<number>(m)
      for (let j = 0; j < m; j++) row[j] = matrix[i * m + j]
      result.push(row)
    }
    return result
  }
  return {
    crossProducts(rho: number) {
      cross.fill(0)
      local.fill(0)
      const logdet = w.mixedCross(w.base, n, m, count, flags, rho)
      return { local, stride, cross: rows(cross), logdet, rho }
    },
    profile(a: number, b: number, c: number, initial: number, differentiate: boolean) {
      const score = time && differentiate
      info.set(cross)
      const logdet = w.mixedProfile(w.base, n, m, count, flags + (score ? 4 : 0), a, b, c, initial)
      return {
        info: rows(info),
        logdet,
        best: score ? x.slice(groups, groups + count * 2 * m) : undefined,
        conditional: score ? x.subarray(groups + count * 2 * m, starts) : undefined,
      }
    },
  }
}
