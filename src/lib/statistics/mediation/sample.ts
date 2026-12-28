// 对齐 R 4.6 set.seed() 的 MT19937 与 sample.int(..., replace = TRUE) 的 Rejection 抽样。
// 50 次预热后跳过保存位置的首项。每个任务独立维护序列，多组按报告顺序接续抽样。
export function uniformSampler(seed: number) {
  const state = new Uint32Array(624)
  for (let i = -51; i < state.length; i++) {
    seed = (Math.imul(69069, seed) + 1) >>> 0
    if (i >= 0) state[i] = seed
  }
  let position = 624
  return () => {
    if (position === 624) {
      for (let i = 0; i < 624; i++) {
        const v = (state[i] & 0x80000000) | (state[(i + 1) % 624] & 0x7fffffff)
        state[i] = state[(i + 397) % 624] ^ (v >>> 1) ^ (v & 1 ? 0x9908b0df : 0)
      }
      position = 0
    }
    let v = state[position++]
    v ^= v >>> 11
    v ^= (v << 7) & 0x9d2c5680
    v ^= (v << 15) & 0xefc60000
    const word = (v ^ (v >>> 18)) >>> 0
    return (word || 0.5) / 4294967296
  }
}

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
