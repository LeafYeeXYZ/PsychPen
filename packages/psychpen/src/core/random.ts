import { p2z } from './distribution/z.ts'

// R 的 MT19937 初始化在 50 次预热后跳过保存位置的首项。
// 624 个字恰好对应 312 个 Inversion 正态分位点。
function blocks(seed: number) {
  const state = new Uint32Array(624)
  for (let i = -51; i < state.length; i++) {
    seed = (Math.imul(69069, seed) + 1) >>> 0
    if (i >= 0) state[i] = seed
  }
  return () => {
    for (let i = 0; i < 624; i++) {
      const v = (state[i] & 0x80000000) | (state[i === 623 ? 0 : i + 1] & 0x7fffffff)
      state[i] = state[i < 227 ? i + 397 : i - 227] ^ (v >>> 1) ^ (-(v & 1) & 0x9908b0df)
    }
    return state
  }
}

function word(v: number) {
  v ^= v >>> 11
  v ^= (v << 7) & 0x9d2c5680
  v ^= (v << 15) & 0xefc60000
  return (v ^ (v >>> 18)) >>> 0
}

export function uniformSampler(seed: number) {
  const next = blocks(seed)
  let state = next(),
    i = 0
  return () => {
    if (i === state.length) {
      state = next()
      i = 0
    }
    return (word(state[i++]) || 0.5) / 4294967296
  }
}

export function normalSampler(seed: number) {
  const next = blocks(seed)
  let state = next(),
    i = 0
  function fill(values: Float64Array) {
    let j = 0,
      index = i,
      batch = state
    while (j < values.length) {
      if (index === batch.length) {
        batch = next()
        index = 0
      }
      const end = Math.min(values.length, j + (batch.length - index) / 2)
      for (; j < end; j++, index += 2) {
        // 首次抽样仅取高 27 位，第二次保留 R 对零的修正。
        const high = word(batch[index]) >>> 5
        const low = word(batch[index + 1]) || 0.5
        values[j] = (high + low / 4294967296) / 134217728
      }
    }
    i = index
    state = batch
    for (let k = 0; k < values.length; k++) values[k] = p2z(values[k])
  }
  // 旋转的随机起点接着平行分析的序列抽取。
  const scalar = new Float64Array(1)
  function draw() {
    fill(scalar)
    return scalar[0]
  }
  return { fill, draw }
}
