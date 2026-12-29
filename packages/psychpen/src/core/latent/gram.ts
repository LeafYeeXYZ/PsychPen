import type { Compute } from '../compute.ts'

// The influence columns already have zero population mean. Preserve the
// grouping used by centeredProduct without subtracting four zeros per pair.
export function influenceProduct(a: Float64Array, b: Float64Array) {
  let sum = 0
  for (let start = 0; start < a.length; start += 128) {
    const end = Math.min(start + 128, a.length)
    let part = 0,
      i = start
    for (; i + 3 < end; i += 4) {
      part += a[i] * b[i] + a[i + 1] * b[i + 1] + (a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3])
    }
    for (; i < end; i++) part += a[i] * b[i]
    sum += part
  }
  return sum
}

// Signed radix-256 convolution. A lane sums at most 8 * 8192 * 128²
// (< 2³¹). Accumulate eight diagonals exactly before converting to binary64.
const diagonals = Array.from(
  { length: 8 },
  (_diagonal, d) =>
    's[' +
    d +
    '] += ' +
    Array.from({ length: d + 1 }, (_, i) => 'dot4I8Packed(x[' + i + '],y[' + (d - i) + '])').join(
      '+',
    ) +
    ';',
).join('\n')
const shader = `
@group(0) @binding(0) var<storage,read> a:array<array<u32,8>>;
@group(0) @binding(1) var<storage,read> dims:array<u32>;
@group(0) @binding(2) var<storage,read_write> out:array<array<i32,8>>;
@compute @workgroup_size(8,8)
fn gram(@builtin(global_invocation_id) id:vec3u){
  let i=id.x; let j=id.y;
  if(i>=dims[0] || j>i){return;}
  var s:array<i32,8>;
  for(var k=0u;k<dims[1];k++){
    let x=a[i*dims[1]+k]; let y=a[j*dims[1]+k];
    ${diagonals}
  }
  out[i*(i+1u)/2u+j]=s;
}`

export async function packedGram(vectors: Float64Array[], compute: Compute) {
  const q = vectors.length,
    n = vectors[0].length,
    width = Math.ceil(n / 4)
  if (n > 8192) throw new RangeError('Gram panel too large')
  const packed = new Int8Array(q * width * 32)
  const scales = vectors.map((v, j) => {
    let max = 0
    for (let r = 0; r < n; r++) max = Math.max(max, Math.abs(v[r]))
    const scale = max ? 2 ** (Math.floor(Math.log2(max)) - 5) : 1
    if (!(scale > 0 && Number.isFinite(scale))) throw new RangeError('Invalid scale')
    for (let r = 0; r < n; r++) {
      const base = (j * width + (r >> 2)) * 32 + (r & 3)
      // Four biased bytes sum to 0x80808080. Split at byte four
      // before biasing, so the low bits survive a large common offset.
      const x = (v[r] / scale) * 16777216
      let upper = Math.floor(x + 128 / 255)
      let lower = Math.round((x - upper) * 4294967296)
      if (lower < -0x80808080) {
        upper--
        lower += 4294967296
      }
      if (lower > 0x7f7f7f7f) {
        upper++
        lower -= 4294967296
      }
      const hi = (upper + 0x80808080) ^ 0x80808080
      const lo = (lower + 0x80808080) ^ 0x80808080
      packed[base] = hi >> 24
      packed[base + 4] = hi >> 16
      packed[base + 8] = hi >> 8
      packed[base + 12] = hi
      packed[base + 16] = lo >> 24
      packed[base + 20] = lo >> 16
      packed[base + 24] = lo >> 8
      packed[base + 28] = lo
    }
    return scale
  })
  const groups = Math.ceil(q / 8)
  const buf = await compute({
    shader,
    input: [packed, new Uint32Array([q, width])],
    scratch: [],
    output: q * (q + 1) * 16,
    passes: [['gram', groups, groups]],
    repeat: 1,
  })
  const words = new Int32Array(buf)
  const sums = new Float64Array((q * (q + 1)) / 2)
  for (let i = 0, t = 0; i < q; i++) {
    for (let j = 0; j <= i; j++, t++) {
      let value = 0
      for (let d = 7; d >= 0; d--) value = value / 256 + words[t * 8 + d]
      sums[t] = value * scales[i] * scales[j]
    }
    // Check the norm of every column before using the device result.
    const norm = influenceProduct(vectors[i], vectors[i])
    if (!(Math.abs(norm - sums[t - 1]) <= 1e-12 * Math.max(1, norm)))
      throw Error('Invalid GPU norm')
    sums[t - 1] = norm
  }
  return sums
}
