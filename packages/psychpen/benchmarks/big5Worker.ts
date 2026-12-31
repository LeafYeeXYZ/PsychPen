import { big5Fields, big5Models } from './big5.ts'

function compare(a: unknown, b: unknown, field = '') {
  if (Object.is(a, b)) return
  if (
    typeof a === 'number' &&
    typeof b === 'number' &&
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    !Number.isInteger(b) &&
    Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b))
  )
    return
  if (a instanceof Float64Array && b instanceof Float64Array && a.length === b.length) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) compare(a[i], b[i], field + '.' + i)
    return
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = Object.keys(b)
    if (keys.length !== Object.keys(a).length) throw Error(field)
    for (const key of keys) compare(Reflect.get(a, key), Reflect.get(b, key), field + '.' + key)
    return
  }
  throw Error(field + ' ' + String(a) + ' vs ' + String(b))
}

async function run(target: 'WLSMV' | 'LPA' | 'precision') {
  const data = new Float64Array(await (await fetch('/big')).arrayBuffer())
  const n = data.length / 50
  const big = Array.from({ length: 50 }, (_, i) => data.subarray(i * n, (i + 1) * n))
  const models = big5Models(big)
  if (target === 'precision') {
    return { WLSMV: big5Fields(models.WLSMV()), LPA: big5Fields(models.LPA()) }
  }
  const fit = models[target]
  const timings = []
  let first: ReturnType<typeof fit> | undefined
  for (let round = 0; round <= 7; round++) {
    const start = performance.now()
    const result = fit()
    const elapsed = performance.now() - start
    if (first) compare(result, first, target)
    else {
      big5Fields(result)
      first = result
    }
    console.log(target, round, elapsed)
    timings.push([target, 'BIG5', n, round, elapsed.toFixed(3)])
  }
  return { timings }
}

globalThis.addEventListener('message', ({ data }: MessageEvent<'WLSMV' | 'LPA' | 'precision'>) => {
  void run(data)
    .then((result) => postMessage(result))
    .catch((e) => postMessage({ error: String(e) }))
})
