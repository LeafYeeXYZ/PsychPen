import { acceleratedProfiles, estimateProfiles, type ProfileInput } from 'psychpen/profiles'
import { acceleratedOrdinal, latentModel, type CfaInput } from 'psychpen/sem'

import type { Compute } from '../src/core/compute.ts'

type Series = Float64Array[]
export const cfa = (columns: Series, sizes: number[]): CfaInput => ({
  kind: 'cfa',
  groups: [columns],
  sizes,
  estimator: 'WLSMV',
  fiml: false,
  compare: false,
  steps: [],
})
export const lpa = (columns: Series, starts: number, seed: number): ProfileInput => ({
  columns,
  maxClasses: 2,
  starts,
  seed,
  varying: false,
  standardized: true,
})

export function big5Fields(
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

type Fit = ReturnType<
  | typeof acceleratedOrdinal
  | typeof acceleratedProfiles
  | typeof latentModel
  | typeof estimateProfiles
>

export function big5Models(
  big: Series,
  cpu = { latentModel, estimateProfiles },
): Record<'WLSMV' | 'LPA', (compute?: Compute) => Fit> {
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
  return {
    WLSMV: (compute?: Compute) => (compute ? acceleratedOrdinal(w, compute) : cpu.latentModel(w)),
    LPA: (compute?: Compute) =>
      compute
        ? acceleratedProfiles(lpa(scales5, 20, 1234), compute)
        : cpu.estimateProfiles(
            lpa(
              scales5.map((x) => x.slice()),
              20,
              1234,
            ),
          ),
  }
}
