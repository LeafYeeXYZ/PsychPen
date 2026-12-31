import { threads, type Plan, type Resampling } from './jobs.ts'

const rowsPerThread = 3_000_000
export const minParallelRows = 3 * rowsPerThread

export type Evaluate = (rows: Uint32Array) => number[] | undefined

export function batch(evaluate: Evaluate, n: number, indices: Uint32Array, width: number) {
  const out = new Float64Array((indices.length / n) * width)
  for (let i = 0, j = 0; i < indices.length; i += n, j += width) {
    const row = evaluate(indices.subarray(i, i + n))
    if (row?.every(Number.isFinite)) out.set(row, j)
    else out[j] = NaN
  }
  return out
}

export function* resample(
  model: Resampling,
  evaluate: Evaluate,
  sample: (rows: Uint32Array) => void,
  draws: Float64Array[],
  limit: number,
  progress?: (used: number, attempts: number, valid: boolean) => void,
): Plan<{ used: number; attempts: number }> {
  const n = model.kind === 'sem' ? model.n : model.columns[0].length,
    p = model.kind === 'sem' ? model.groups[0].length : model.columns.length
  const total = draws[0].length,
    width = draws.length
  const refit = model.kind === 'sem' ? model.refit : undefined
  const k = model.kind === 'validity' ? model.parameters : (refit?.model.k ?? 0)
  // A resample can only reuse or omit the original FIML patterns. Each stores a covariance matrix.
  let extra = refit ? 48 * k * k + 16 * refit.patterns * p * p : 0
  if (model.kind === 'validity') {
    // Account for row objects, refit workspaces and ordinal moment covariance panels.
    const q = model.levels.length
      ? (p * (p - 1)) / 2 + model.levels.reduce((v, l) => v + l - 1, 0)
      : 0
    extra = 64 * p * n + 96 * k * k + 48 * q * q + 8 * Math.min(n, 8192) * q
  }
  const size = Math.max(1, Math.min(k ? 16 : 64, Math.floor(1024 ** 2 / (4 * n + 8 * width))))
  // The coordinator consumes the original stream. SEM refits also iterate over a
  // dense parameter metric, so even a small sample can justify parallelism.
  const weight =
    model.kind === 'simple' || model.kind === 'statistic' ? 1 : Math.max(1, (p * p) / 16)
  const count = threads(
    ((n * weight + (k * k * p) / 2) * total) / rowsPerThread,
    8 * n * (6 * p + size) + 16 * size * width + extra,
    total / size,
  )
  let used = 0,
    attempts = 0
  const idx = new Uint32Array(n)
  while (used < total && attempts < limit) {
    // Never sample past a group's last valid draw, including retries.
    const take = Math.min(total - used, limit - attempts)
    if (count < 3 || take < 2 * size) {
      for (let i = 0; i < take; i++) {
        sample(idx)
        const row = evaluate(idx)
        const valid = !!row?.every(Number.isFinite)
        if (row && valid) {
          for (let j = 0; j < width; j++) draws[j][used] = row[j]
          used++
        }
        attempts++
        progress?.(used, attempts, valid)
      }
      continue
    }
    let start = 0,
      read = 0
    const ready = new Map<number, Float64Array>()
    yield {
      model,
      workers: Math.min(count - 1, Math.ceil(take / size)),
      next() {
        if (start === take) return
        const first = start
        start = Math.min(take, start + size)
        const input = new Uint32Array((start - first) * n)
        for (let i = 0; i < input.length; i += n) sample(input.subarray(i, i + n))
        return {
          input: input.buffer,
          finish(result) {
            ready.set(
              first,
              result instanceof Float64Array ? result : batch(evaluate, n, input, width),
            )
            // Worker completion order must not affect paired contrasts or progress callbacks.
            for (let rows = ready.get(read); rows; rows = ready.get(read)) {
              ready.delete(read)
              for (let i = 0; i < rows.length; i += width) {
                const valid = Number.isFinite(rows[i])
                if (valid) {
                  for (let j = 0; j < width; j++) draws[j][used] = rows[i + j]
                  used++
                }
                read++
                attempts++
                progress?.(used, attempts, valid)
              }
            }
          },
        }
      },
    }
  }
  return { used, attempts }
}
