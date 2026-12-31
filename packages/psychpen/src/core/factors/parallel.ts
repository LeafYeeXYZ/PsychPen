import { correlation } from '../matrix.ts'
import { threads, type Input, type Phase } from '../parallel/jobs.ts'
import { normalSampler } from '../random.ts'
import { commonRoots } from './extract.ts'
import { permutationTask, type PermutationJob } from './permutation.ts'
import { rotationTask, type RotationJob } from './rotate.ts'
import { stabilityTask, type StabilityJob } from './stability.ts'

type Simulation = { kind: 'efa'; n: number; p: number }
export type FactorJob = Simulation | RotationJob | StabilityJob | PermutationJob

function simulation(n: number, p: number, normal: ReturnType<typeof normalSampler>) {
  const sample = Array.from({ length: p }, () => new Float64Array(n))
  return () => {
    for (const col of sample) normal.fill(col)
    return commonRoots(correlation(sample), true)
  }
}

export function factorTask(model: FactorJob) {
  if (model.kind === 'stability') return stabilityTask(model)
  if (model.kind === 'rotation') return rotationTask(model)
  if ('columns' in model) return permutationTask(model)
  const { n, p } = model
  const normal = normalSampler(0, n * p)
  const simulate = simulation(n, p, normal)
  return (input: Input) => {
    const count = normal.restore(input)
    const out = new Float64Array(count * p)
    for (let i = 0; i < count; i++) out.set(simulate(), i * p)
    return out
  }
}

export function* simulations(
  n: number,
  p: number,
  iterations: number,
  normal: ReturnType<typeof normalSampler>,
  progress: (completed: number) => void,
) {
  const failures = { correlation: 0, extraction: 0 }
  const reference = Array.from({ length: p }, () => new Float64Array(iterations))
  // Correlations scale with sample size, but the repeated eigensolves depend only on item count.
  const work = iterations * (n * p * (1 + p / 30) + 5 * p ** 3)
  const count = threads(work / 4_000_000, 16 * n * (p + 1) + 128 * p * p, iterations)
  if (count < 3) {
    const simulate = simulation(n, p, normal)
    for (let b = 0; b < iterations; b++) {
      const roots = simulate()
      for (let j = 0; j < p; j++) reference[j][b] = roots[j]
      progress(b + 1)
    }
    return { reference, workers: 1, valid: iterations, failures }
  }

  // The coordinator advances one MT stream while workers fit independent samples.
  const workers = count - 1
  const size = Math.min(8, Math.ceil(iterations / (workers * 4)))
  const model: Simulation = { kind: 'efa', n, p }
  let retry: ReturnType<typeof factorTask> | undefined
  let start = 0,
    completed = 0
  yield {
    workers,
    model,
    next() {
      if (start === iterations) return
      const first = start
      start = Math.min(first + size, iterations)
      const input = normal.reserve(start - first, n * p)
      return {
        input,
        finish(result) {
          const roots =
            result instanceof Float64Array ? result : (retry ??= factorTask(model))(input)
          for (let i = 0; i < roots.length; i += p) {
            for (let j = 0; j < p; j++) reference[j][first + i / p] = roots[i + j]
            progress(++completed)
          }
        },
      }
    },
  } satisfies Phase
  return { reference, workers, valid: iterations, failures }
}
