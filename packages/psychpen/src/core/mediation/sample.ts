import { uniformSampler } from '../random.ts'

// Match R’s sample.int(..., replace = TRUE) with one random stream across groups in report order.
export function rowSampler(seed: number) {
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
