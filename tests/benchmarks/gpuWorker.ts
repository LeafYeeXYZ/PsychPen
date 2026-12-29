import { acceleratedProfiles, estimateProfiles, type ProfileInput } from 'psychpen/profiles'
import { acceleratedOrdinal, latentModel, type CfaInput } from 'psychpen/sem'

import { gpuSession } from '../../src/lib/calculates/gpu'

type Series = Float64Array[]
const cfa = (columns: Series, sizes: number[]): CfaInput => ({
  kind: 'cfa',
  groups: [columns],
  sizes,
  estimator: 'WLSMV',
  fiml: false,
  compare: false,
  steps: [],
})
const lpa = (columns: Series, starts: number, seed: number): ProfileInput => ({
  columns,
  maxClasses: 2,
  starts,
  seed,
  varying: false,
  standardized: true,
})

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

function big5Fields(
  result: Awaited<ReturnType<typeof acceleratedProfiles | typeof acceleratedOrdinal>>,
) {
  const fields: Record<string, number> = {}
  if ('candidates' in result) {
    const {
      chosen,
      scales,
      order,
      counts,
      average,
      bestK,
      candidates: [one, two],
    } = result
    if (chosen.k !== 2 || !one.converged || !two.converged) throw Error('Invalid LPA solution')
    Object.assign(fields, {
      logLik: two.ll,
      AIC: two.aic,
      BIC: two.bic,
      entropy: two.entropy,
      sabic: two.sabic,
      'one.ll': one.ll,
      'one.aic': one.aic,
      'one.bic': one.bic,
      'one.sabic': one.sabic,
      'one.parameters': one.parameters,
      parameters: two.parameters,
      bestK,
    })
    for (const [i, c] of order.entries()) {
      fields['count' + (i + 1)] = counts[i]
      fields['average' + (i + 1)] = average[i]
      for (const [j, { mean, sd }] of scales.entries()) {
        fields['mean' + (5 * i + j + 1)] = mean + sd * chosen.means[5 * c + j]
        if (!i) fields['sd' + (j + 1)] = sd * Math.sqrt(chosen.variances[5 * c + j])
      }
    }
  } else {
    if (!('steps' in result) || result.fit[0] !== 2) throw Error('Invalid WLSMV solution')
    const [, chiSquare, df, p, CFI, TLI, RMSEA, low, high, SRMR] = result.fit
    Object.assign(fields, { chiSquare, df, p, CFI, TLI, RMSEA, low, high, SRMR })
    let free = 0
    for (const [i, x] of result.loadings.entries()) {
      const item = 'ENA'[Math.floor(i / 10)] + ((i % 10) + 1)
      fields['std.' + item] = x[7]
      if (i % 10) {
        fields[item] = x[3]
        fields[item + 'SE'] = x[4]
        free++
        fields['loading' + free + '.z'] = x[5]
        fields['loading' + free + '.p'] = x[6]
      }
    }
    for (const [i, row] of result.quality.entries()) {
      fields['quality' + (i + 1) + '.cr'] = row[2]
      fields['quality' + (i + 1) + '.ave'] = row[3]
    }
    for (const [key, values] of [
      ['correlation', result.correlations],
      ['htmt', result.htmt],
    ] as const) {
      for (const [, i, j, v] of values)
        fields[key + (['12', '13', '23'].indexOf(String(i) + j) + 1)] = v
    }
  }
  if (!Object.values(fields).every(Number.isFinite)) throw Error('Non-finite BIG5 result')
  return fields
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
  if (!session) throw Error('No hardware WebGPU adapter')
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
    const reverse = new Set([2, 4, 6, 8, 10, 12, 14, 21, 23, 25, 27, 32, 34, 36, 38, 42, 44, 46])
    const scales5 = Array.from({ length: 5 }, (_dimension, d) =>
      big[d * 10].map((_, i) => {
        let total = 0
        for (let j = d * 10; j < d * 10 + 10; j++)
          total += reverse.has(j + 1) ? 6 - big[j][i] : big[j][i]
        return total
      }),
    )
    const w = cfa(big.slice(0, 30), [10, 10, 10])
    const cases = {
      WLSMV: (gpu: boolean) => (gpu ? acceleratedOrdinal(w, compute) : latentModel(w)),
      LPA: (gpu: boolean) =>
        gpu
          ? acceleratedProfiles(lpa(scales5, 20, 1234), compute)
          : estimateProfiles(
              lpa(
                scales5.map((x) => x.slice()),
                20,
                1234,
              ),
            ),
    }
    if (target === 'precision') {
      const outputs: Record<string, Record<string, number>[]> = {}
      for (const [id, model] of Object.entries(cases)) {
        const cpu = await model(false),
          gpu = await model(true)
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
          values[i] = await fitModel(Boolean(i))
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
