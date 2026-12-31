import { normalCoefficients, p2z } from './distribution/z.ts'
import { randomKernel } from './kernels.ts'
import { wasm } from './wasm.ts'

// Match R’s MT19937 initialization by skipping 50 warm-up draws and the position word.
// Each 624-word block supplies 312 normal draws by inversion.
function blocks(seed: number, state: Uint32Array = new Uint32Array(624)) {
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

export function normalSampler(seed: number, draws = 0) {
  const capacity = 8192
  const header = 624 * 4 + 8 * normalCoefficients.length
  const kernel =
    draws >= 8192 ? wasm(randomKernel, header + 8 * capacity, 'advance', 'normals') : undefined
  const output = kernel && new Float64Array(kernel.memory.buffer, kernel.base + header, capacity)
  if (kernel)
    new Float64Array(kernel.memory.buffer, kernel.base + 624 * 4, normalCoefficients.length).set(
      normalCoefficients,
    )
  const next = blocks(seed, kernel && new Uint32Array(kernel.memory.buffer, kernel.base, 624))
  const state = next()
  let i = 0
  function fill(values: Float64Array) {
    if (kernel && output && values.length >= 16) {
      for (let start = 0; start < values.length; start += capacity) {
        const size = Math.min(values.length - start, capacity)
        i = kernel.normals(kernel.base, i, output.byteOffset, size)
        values.set(size === capacity ? output : output.subarray(0, size), start)
      }
      return
    }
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
    for (let k = 0; k < values.length; k++) values[k] = p2z(values[k])
  }
  // Rotation starts continue the stream used for parallel analysis.
  const scalar = new Float64Array(1)
  function draw() {
    fill(scalar)
    return scalar[0]
  }
  // A normal consumes exactly two MT words. Advance only the recurrence on the
  // coordinator and send one starting state per batch, never the sample matrix.
  function reserve(count: number, size: number) {
    const snapshot = new Uint32Array(state.length + 2)
    snapshot[0] = count
    snapshot[1] = i
    snapshot.set(state, 2)
    const end = i + 2 * count * size
    const steps = Math.floor(end / state.length)
    if (kernel) kernel.advance(kernel.base, steps)
    else for (let j = 0; j < steps; j++) next()
    i = end % state.length
    return snapshot.buffer
  }
  function restore(input: ArrayBufferLike) {
    const snapshot = new Uint32Array(input)
    i = snapshot[1]
    state.set(snapshot.subarray(2))
    return snapshot[0]
  }
  return { fill, draw, reserve, restore }
}
