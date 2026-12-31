import { bootstrapKernel } from '../kernels.ts'
import { uniformSampler } from '../random.ts'
import { wasm } from '../wasm.ts'

// Match R’s sample.int(..., replace = TRUE) with one random stream across groups in report order.
export function rowSampler(seed: number) {
  // Bound scratch space even when a single group contains millions of observations.
  const capacity = 16384
  const w = wasm(bootstrapKernel, capacity * 4, 'seed', 'sample')
  if (w) {
    w.seed(seed)
    const block = new Uint32Array(w.memory.buffer, w.base, capacity)
    return (indices: Uint32Array) => {
      const n = indices.length
      const mask = 2 ** Math.ceil(Math.log2(n)) - 1
      for (let start = 0; start < n; start += capacity) {
        const size = Math.min(capacity, n - start)
        w.sample(w.base, size, n, mask)
        indices.set(size === capacity ? block : block.subarray(0, size), start)
      }
    }
  }
  const uniform = uniformSampler(seed)
  const next16 = () => Math.floor(uniform() * 65536)

  return (indices: Uint32Array) => {
    const n = indices.length
    const bits = Math.ceil(Math.log2(n))
    const mask = 2 ** bits - 1
    for (let i = 0; i < n; i++) {
      let draw
      do {
        draw = bits < 16 ? next16() : (next16() << 16) | next16()
        draw = (draw & mask) >>> 0
      } while (draw >= n)
      indices[i] = draw
    }
  }
}
