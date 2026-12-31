// Keep the library independent of DOM and Node type declarations.
interface Memory {
  buffer: ArrayBuffer
  grow(pages: number): number
}
interface Functions {
  jacobi(matrix: number, vectors: number, n: number, tolerance: number): number
  product(left: number, right: number, out: number, m: number, k: number, n: number): void
  normalScores(
    x: number,
    weights: number,
    score: number,
    out: number,
    n: number,
    p: number,
    k: number,
  ): void
  normals(state: number, index: number, output: number, n: number): number
  advance(state: number, blocks: number): void
  logitOuter(
    info: number,
    x: number,
    prob: number,
    p: number,
    d: number,
    k: number,
    weight: number,
  ): void
  logitProducts(matrix: number, out: number, n: number, j: number): void
  mixedCross(base: number, n: number, m: number, groups: number, flags: number, rho: number): number
  mixedProfile(
    base: number,
    n: number,
    m: number,
    groups: number,
    flags: number,
    a: number,
    b: number,
    c: number,
    logdet: number,
  ): number
  reflect(matrix: number, n: number, columns: number, i: number): number
  expectation(
    x: number,
    post: number,
    weights: number,
    means: number,
    precision: number,
    norm: number,
    n: number,
    p: number,
    k: number,
  ): number
  moments(
    x: number,
    post: number,
    weights: number,
    means: number,
    variances: number,
    n: number,
    p: number,
    k: number,
    varying: number,
  ): void
  gram(x: number, pair: number, out: number, n: number, stride: number, q: number): void
  average(x: number, n: number): number
  cross(x: number, y: number, n: number, xm: number, ym: number): number
  qr(source: number, rows: number, matrix: number, n: number, p: number): number
  seed(value: number): void
  sample(rows: number, count: number, n: number, mask: number): void
}

function provides<K extends keyof Functions>(
  exports: Partial<Functions>,
  names: K[],
): exports is Pick<Functions, K> {
  return names.every((name) => typeof exports[name] === 'function')
}

declare function atob(text: string): string
declare const WebAssembly: {
  Module: new (bytes: Uint8Array) => object
  Instance: new (
    module: object,
    imports: { env: Math },
  ) => {
    exports: Partial<Functions> & { memory: Memory; __heap_base: { value: number } }
  }
}

const modules = new Map<string, object>()

// Share compiled code but isolate mutable state, including nested calls from callbacks.
export function wasm<K extends keyof Functions>(
  source: string,
  bytes: number,
  ...names: K[]
): (Pick<Functions, K> & { memory: Memory; base: number }) | undefined {
  if (
    typeof WebAssembly === 'undefined' ||
    typeof atob !== 'function' ||
    !Number.isSafeInteger(bytes) ||
    bytes < 0 ||
    bytes > 2 ** 31
  )
    return
  try {
    let module = modules.get(source)
    if (!module) {
      module = new WebAssembly.Module(Uint8Array.from(atob(source), (s) => s.charCodeAt(0)))
      modules.set(source, module)
    }
    const { exports } = new WebAssembly.Instance(module, { env: Math })
    if (!provides(exports, names)) return
    const { memory, __heap_base } = exports
    const base = __heap_base.value
    const extra = base + bytes - memory.buffer.byteLength
    if (extra > 0) memory.grow(Math.ceil(extra / 65536))
    return { ...exports, base }
  } catch {
    // SIMD, dynamic compilation or sufficient linear memory may be unavailable.
    return undefined
  }
}
