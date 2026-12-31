import { tx } from '../../locale.ts'
import { remaining, threads, type Input, type Phase } from '../parallel/jobs.ts'
import { uniformSampler } from '../random.ts'
import { commonRoots } from './extract.ts'
import type { FactorInput } from './index.ts'
import { resampledMatrix } from './sample.ts'

export type PermutationJob = Pick<FactorInput, 'columns' | 'ordinal' | 'ordinalItems'> & {
  kind: 'efa'
}

function shuffledIndices(n: number, p: number, draw: () => number) {
  const order = new Uint32Array(n * p)
  for (let start = 0; start < order.length; start += n) {
    for (let i = 0; i < n; i++) order[start + i] = i
    for (let i = n - 1; i > 0; i--) {
      const j = start + Math.floor((i + 1) * draw())
      const value = order[start + i]
      order[start + i] = order[j]
      order[j] = value
    }
  }
  return order.buffer
}

export function permutationTask({ columns, ordinal, ordinalItems }: PermutationJob) {
  const n = columns[0].length
  const sample = columns.map(() => new Float64Array(n))
  return (input: Input) => {
    const order = new Uint32Array(input)
    for (let j = 0; j < columns.length; j++)
      for (let i = 0; i < n; i++) sample[j][i] = columns[j][order[j * n + i]]
    let r
    try {
      r = resampledMatrix(sample, ordinal, ordinalItems)
    } catch {
      return new Float64Array([0])
    }
    try {
      const roots = commonRoots(r)
      if (roots.every(Number.isFinite)) return new Float64Array(roots)
    } catch {
      // Report extraction failures separately from invalid correlation matrices.
    }
    return new Float64Array([1])
  }
}

export function* permutations(
  { columns, ordinal, ordinalItems, seed, iterations }: FactorInput,
  progress: (completed: number) => void,
) {
  const n = columns[0].length,
    p = columns.length
  const model: PermutationJob = { kind: 'efa', columns, ordinal, ordinalItems }
  const ordered = ordinalItems?.length ?? p
  const work =
    iterations * (n * p + ordered ** 2 * 3000 + n * ordered * (p - ordered) * 20 + 5 * p ** 3)
  const count = threads(work / 4_000_000, 64 * n * p + 256 * p ** 2, iterations)
  const workers = Math.max(1, count - 1)
  const draw = uniformSampler(seed)
  const results = Array<Float64Array>(iterations)
  let fallback: ReturnType<typeof permutationTask> | undefined
  let next = 0,
    completed = 0
  const phase: Phase = {
    model,
    workers,
    next() {
      if (next === iterations) return
      const b = next++
      const input = shuffledIndices(n, p, draw)
      return {
        input,
        finish(result) {
          results[b] =
            result instanceof Float64Array ? result : (fallback ??= permutationTask(model))(input)
          progress(++completed)
        },
      }
    },
  }
  if (workers < 2) remaining(phase)
  else yield phase

  const failures = { correlation: 0, extraction: 0 }
  const reference = Array.from({ length: p }, () => new Float64Array(iterations))
  let valid = 0
  for (const result of results) {
    if (result.length === 1) {
      if (result[0]) failures.extraction++
      else failures.correlation++
      continue
    }
    for (let j = 0; j < p; j++) reference[j][valid] = result[j]
    valid++
  }
  if (valid < 10)
    throw new RangeError(
      tx(
        '平行分析仅 {0} 次有效（相关失败 {1} 次，提取失败 {2} 次）。至少需要 10 次有效置换，请增加次数或检查类别分布',
        'Only {0} valid permutations ({1} correlation and {2} extraction failures). At least 10 are needed. Increase iterations or check category frequencies',
        valid,
        failures.correlation,
        failures.extraction,
      ),
    )
  return { reference: reference.map((x) => x.subarray(0, valid)), workers, valid, failures }
}
