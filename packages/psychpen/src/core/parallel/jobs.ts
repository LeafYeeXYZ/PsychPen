import type { FactorJob } from '../factors/parallel.ts'
import type { SemJob } from '../latent/bootstrap.ts'
import type { OrdinalJob } from '../latent/ordinalSample.ts'
import { type ValidityJob } from '../latent/validityBootstrap.ts'
import type { ConditionalJob } from '../mediation/conditional.ts'
import type { MultipleJob } from '../mediation/multiple.ts'
import type { Fit } from '../profiles.ts'

export type Resampling =
  | SemJob
  | ValidityJob
  | ({ kind: 'multiple'; columns: Float64Array[] } & Omit<MultipleJob, 'groups' | 'seed' | 'B'>)
  | ({ kind: 'conditional' } & Pick<ConditionalJob, 'columns' | 'first' | 'probes'>)
  | { kind: 'simple'; columns: number[][] }
  | { kind: 'statistic'; columns: number[][]; statistic: number }

export type Model =
  | FactorJob
  | OrdinalJob
  | Resampling
  | { kind: 'profiles'; columns: Float64Array[]; k: number; varying: boolean }
// Pass raw buffers to avoid per-element serialization in worker_threads adapters.
export type Input = ArrayBufferLike
// An unconverged start is a successful reply, distinct from a missing message.
export type Output = { fit: Fit | undefined } | Float64Array
export type Request = { model?: Model; input: Input }
export type Task = { input: Input; finish: (value: Output | null) => void }
export type Phase = { workers: number; model: Model; next: () => Task | undefined }
export type Plan<T> = Generator<Phase, T, void>

declare const WebAssembly: unknown
declare const process: {
  getBuiltinModule?: (name: 'os') => { availableParallelism?: () => number }
}
declare const navigator: { hardwareConcurrency?: number; deviceMemory?: number }
const MiB = 1024 ** 2

// Include copies in transit and leave headroom for the coordinator and runtime.
export function threads(work: number, bytes: number, limit: number) {
  if (work < 2 || typeof WebAssembly === 'undefined') return 1
  const device = typeof navigator === 'undefined' ? undefined : navigator
  let cores = device?.hardwareConcurrency
  if (!cores && typeof process !== 'undefined') {
    try {
      cores = process.getBuiltinModule?.('os')?.availableParallelism?.()
    } catch {
      return 1
    }
  }
  if (!cores || !Number.isFinite(cores)) return 1
  const budget = Math.min(256, (device?.deviceMemory || 4) * 64) * MiB
  return Math.max(1, Math.floor(Math.min(8, cores, limit, work, budget / (bytes + 4 * MiB))))
}

export function remaining(phase: Phase) {
  for (let task = phase.next(); task; task = phase.next()) task.finish(null)
}
