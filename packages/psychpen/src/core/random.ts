import { p2z } from './distribution/z.ts'

// Match R’s MT19937 initialization by skipping 50 warm-up draws and the position word.
// Each 624-word block supplies 312 normal draws by inversion.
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
        // R uses the top 27 bits of the first draw and applies its zero correction to the second.
        const high = word(batch[index]) >>> 5
        const low = word(batch[index + 1]) || 0.5
        values[j] = (high + low / 4294967296) / 134217728
      }
    }
    i = index
    state = batch
    for (let k = 0; k < values.length; k++) values[k] = p2z(values[k])
  }
  // Rotation starts continue the stream used for parallel analysis.
  const scalar = new Float64Array(1)
  function draw() {
    fill(scalar)
    return scalar[0]
  }
  return { fill, draw }
}
