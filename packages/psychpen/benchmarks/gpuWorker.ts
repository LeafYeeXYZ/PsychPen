import { acceleratedProfiles } from 'psychpen/profiles'
import { acceleratedOrdinal } from 'psychpen/sem'

import { big5Fields, big5Models, cfa, lpa } from './big5'
import { gpuSession } from './gpuSession'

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

async function loadData(key: string, p: number) {
  const data = new Float64Array(await (await fetch('/' + key)).arrayBuffer())
  const n = data.length / p
  return Array.from({ length: p }, (_, i) => data.subarray(i * n, (i + 1) * n))
}
async function run(target: string) {
  const bfi = await loadData('bfi', 5),
    neuro = await loadData('neuro', 4),
    big = await loadData('big', 50)
  const session = await gpuSession()
  const { compute } = session
  try {
    const fit = await acceleratedOrdinal(cfa(bfi, [5]), compute)
    if (!('steps' in fit) || fit.fit[0] !== 2) throw Error('WLSMV')
    const load = fit.loadings.slice(1)
    const profile = await acceleratedProfiles(lpa(neuro, 5, 2026), compute)
    const {
      chosen,
      order,
      scales,
      candidates: [one, two],
    } = profile
    const checks = {
      WLSMV: [
        ...fit.fit.slice(1, 7),
        fit.fit[9],
        ...fit.loadings.map((x) => x[7]),
        ...load.map((x) => x[3]),
        ...load.map((x) => x[4]),
        ...load.flatMap((x) => x.slice(5, 7)),
        ...fit.fit.slice(7, 9),
        ...fit.quality[0].slice(2, 4),
      ],
      LPA: [
        two.ll,
        two.aic,
        two.bic,
        two.entropy,
        ...order.flatMap((c) =>
          scales.map(({ mean, sd }, j) => mean + sd * chosen.means[c * 4 + j]),
        ),
        ...scales.map(({ sd }, j) => sd * Math.sqrt(chosen.variances[order[0] * 4 + j])),
        ...profile.counts,
        ...profile.average,
        two.sabic,
        one.ll,
        one.aic,
        one.bic,
        one.sabic,
        one.parameters,
        two.parameters,
        profile.bestK,
      ],
    }
    if (target === 'checks') return { checks }
    const cases = big5Models(big)
    if (target === 'precision') {
      const outputs: Record<string, Record<string, number>[]> = {}
      for (const [id, model] of Object.entries(cases)) {
        const cpu = await model(),
          gpu = await model(compute)
        compare(gpu, cpu, id)
        outputs[id] = [big5Fields(cpu), big5Fields(gpu)]
      }
      return outputs
    }
    const timings = []
    for (const [method, fitModel] of Object.entries(cases)) {
      if (method !== target) continue
      for (let round = 0; round <= 7; round++) {
        const values: Awaited<ReturnType<typeof fitModel>>[] = []
        const elapsed: number[] = []
        for (const i of round % 2 ? [1, 0] : [0, 1]) {
          const t = performance.now()
          values[i] = await fitModel(i ? compute : undefined)
          elapsed[i] = performance.now() - t
        }
        for (const result of values) {
          if ('candidates' in result) {
            if (result.candidates.some((c) => !c.converged || !Number.isFinite(c.ll)))
              throw Error('Invalid LPA fit')
          } else if (result.fit[0] !== 2 || !Number.isFinite(result.fit[1]))
            throw Error('Invalid WLSMV fit')
        }
        compare(values[1], values[0], method)
        console.log(method, round, ...elapsed)
        timings.push([method, 'BIG5', big[0].length, round, ...elapsed.map((v) => v.toFixed(3))])
      }
    }
    return { checks, timings }
  } finally {
    session.close()
  }
}

globalThis.addEventListener('message', ({ data }: MessageEvent<string>) => {
  void run(data)
    .then((result) => postMessage(result))
    .catch((e) => postMessage({ error: String(e) }))
})
