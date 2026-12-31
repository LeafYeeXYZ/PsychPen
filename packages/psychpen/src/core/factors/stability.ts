import { tx } from '../../locale.ts'
import { quantile } from '../base.ts'
import { dot, eigen, type Matrix, zeros } from '../matrix.ts'
import { rowSampler } from '../mediation/sample.ts'
import { remaining, threads, type Input, type Phase, type Plan } from '../parallel/jobs.ts'
import { normalSampler } from '../random.ts'
import { procrustes, tuckerCongruence } from './alignment.ts'
import { extract } from './extract.ts'
import type { FactorInput } from './index.ts'
import { bestStart, rotate } from './rotate.ts'
import { resampledMatrix } from './sample.ts'
import { validateTarget } from './target.ts'

export function validateStability(input: FactorInput) {
  const { bootstrap = 0, confidence = 0.95, target, requested, rotation, columns } = input
  if (rotation === 'target') validateTarget(target, columns.length, requested)
  else if (target !== undefined)
    throw new RangeError(
      tx('目标矩阵仅用于目标旋转', 'Use a target matrix only with target rotation'),
    )
  if (bootstrap !== 0 && (!Number.isInteger(bootstrap) || bootstrap < 10 || bootstrap > 10000))
    throw new RangeError(
      tx('载荷 Bootstrap 次数须为 10 至 10000', 'Use 10–10,000 bootstrap draws for loadings'),
    )
  if (!(Number.isFinite(confidence) && confidence > 0 && confidence < 1))
    throw new RangeError(
      tx('置信水平须大于 0 且小于 1', 'Use a confidence level strictly between 0 and 1'),
    )
}

export type StabilityJob = Pick<
  FactorInput,
  'columns' | 'ordinal' | 'ordinalItems' | 'extraction' | 'rotation' | 'target' | 'seed'
> & {
  kind: 'stability'
  load: Matrix
  unrotated: Matrix
}

const stages = ['correlation', 'extraction', 'improper', 'rotation', 'alignment'] as const

// Resamples are already distributed across workers. Never start a second worker pool.
function local<T>(plan: Plan<T>) {
  let step = plan.next()
  while (!step.done) {
    remaining(step.value)
    step = plan.next()
  }
  return step.value
}

export function stabilityTask(model: StabilityJob) {
  const { columns, ordinal, ordinalItems, extraction, rotation, target, seed, load, unrotated } =
    model
  const k = load[0].length
  const sample = columns.map((col) => new Float64Array(col.length))
  const levels = columns.map((col, j) =>
    ordinal || ordinalItems?.includes(j) ? new Set(col).size : 0,
  )
  return (buffer: Input) => {
    const rows = new Uint32Array(buffer)
    let stage: (typeof stages)[number] = 'correlation'
    // A one-element reply identifies the failure stage. Valid replies include k congruences and p × k loadings.
    const failure = () => new Float64Array([stages.indexOf(stage)])
    try {
      for (const [j, col] of columns.entries()) {
        const x = sample[j]
        for (let i = 0; i < x.length; i++) x[i] = col[rows[i + 1]]
        if (levels[j] && new Set(x).size !== levels[j]) return failure()
      }
      const r = resampledMatrix(sample, ordinal, ordinalItems)
      stage = 'extraction'
      const fit = extract(r, k, extraction)
      stage = 'improper'
      if (fit.h.some((x) => !(x >= 0 && x < 1))) return failure()
      stage = 'alignment'
      const axes = procrustes(unrotated, fit.load)
      stage = 'rotation'
      const start =
        k > 1 && (rotation === 'oblimin' || rotation === 'geominQ')
          ? local(bestStart(axes, rotation, normalSampler((seed + rows[0] + 1) >>> 0).draw, 1))
          : undefined
      const rotated = rotate(axes, rotation, start, target)
      stage = 'improper'
      if (!(eigen(rotated.phi).values[k - 1] > 1e-8)) return failure()
      stage = 'alignment'
      const { aligned, coefficients } = tuckerCongruence(load, rotated.load)
      return new Float64Array([...coefficients, ...aligned.flat()])
    } catch {
      return failure()
    }
  }
}

function primaryIndex(row: ArrayLike<number>) {
  let index = 0
  for (let j = 1; j < row.length; j++) if (Math.abs(row[j]) > Math.abs(row[index])) index = j
  return index
}

function summarize(results: Float64Array[], load: Matrix, confidence: number, admissible: boolean) {
  const k = load[0].length
  const failures = { correlation: 0, extraction: 0, improper: 0, rotation: 0, alignment: 0 }
  const congruence = Array<number>(k).fill(0)
  const primary = load.map(() => 0)
  const expected = load.map(primaryIndex)
  let valid = 0
  for (const draw of results) {
    if (draw.length === 1) {
      failures[stages[draw[0]]]++
      continue
    }
    results[valid++] = draw
    for (let j = 0; j < k; j++) congruence[j] += draw[j]
    for (let i = 0; i < load.length; i++)
      if (primaryIndex(draw.subarray((i + 1) * k, (i + 2) * k)) === expected[i]) primary[i]++
  }
  const report = admissible && valid >= 0.9 * results.length
  const tail = (1 - confidence) / 2
  const lower = zeros(load.length, k),
    upper = zeros(load.length, k)
  const values = new Float64Array(valid)
  for (let i = 0; i < load.length; i++) {
    for (let j = 0; j < k; j++) {
      const index = (i + 1) * k + j
      for (let b = 0; b < valid; b++) values[b] = results[b][index]
      values.sort()
      lower[i][j] = report ? quantile(values, tail, true) : NaN
      upper[i][j] = report ? quantile(values, 1 - tail, true) : NaN
    }
  }
  return {
    attempts: results.length,
    admissible,
    valid,
    failures,
    confidence,
    lower,
    upper,
    congruence: congruence.map((v) => v / valid),
    primary: primary.map((v) => v / valid),
  }
}

export function* loadingBootstrap(
  input: FactorInput,
  load: Matrix,
  unrotated: Matrix,
  progress?: (message: string) => void,
  phi?: Matrix,
) {
  const {
    bootstrap: attempts = 0,
    confidence = 0.95,
    columns,
    ordinal,
    ordinalItems,
    extraction,
    rotation,
    target,
    seed,
  } = input
  const n = columns[0].length,
    p = columns.length,
    k = load[0].length
  const admissible =
    unrotated.every((row) => dot(row, row) < 1) && (!phi || eigen(phi).values[k - 1] > 1e-8)
  const model: StabilityJob = {
    kind: 'stability',
    columns,
    ordinal,
    ordinalItems,
    extraction,
    rotation,
    target,
    seed,
    load,
    unrotated,
  }
  const results = Array<Float64Array>(attempts)
  const draw = rowSampler(seed)
  const work =
    attempts *
    (n * p * p * (ordinalItems ? 10 : 1) +
      50 * p ** 3 +
      (ordinal ? p * p * 3000 : 0) +
      (rotation === 'oblimin' || rotation === 'geominQ' ? 2000 * p * k * k : 0))
  const count = threads(
    work / 4_000_000,
    64 * n * p + 256 * p * p + 8 * attempts * (p + 1) * k,
    attempts,
  )
  let next = 0,
    completed = 0
  let fallback: ReturnType<typeof stabilityTask> | undefined
  const phase: Phase = {
    model,
    workers: Math.max(1, count - 1),
    next() {
      if (next === attempts) return
      const b = next++
      const indices = new Uint32Array(n + 1)
      indices[0] = b
      draw(indices.subarray(1))
      return {
        input: indices.buffer,
        finish(result) {
          results[b] =
            result instanceof Float64Array
              ? result
              : (fallback ??= stabilityTask(model))(indices.buffer)
          progress?.(
            tx('载荷 Bootstrap {0} / {1}', 'Loading bootstrap {0} / {1}', ++completed, attempts),
          )
        },
      }
    },
  }
  if (count < 3) remaining(phase)
  else yield phase
  return summarize(results, load, confidence, admissible)
}
