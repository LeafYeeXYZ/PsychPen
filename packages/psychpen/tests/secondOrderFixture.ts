import type { SecondOrderOptions } from 'psychpen/sem'

export const settings = {
  factors: { A: ['x1', 'x2', 'x3'], B: ['x4', 'x5', 'x6'], C: ['x7', 'x8', 'x9'] },
  group: 'site',
  referenceGroup: 'ref',
  release: [
    { item: 'x2', group: 'alt', parameter: 'loading' },
    { item: 'x2', group: 'alt', parameter: 'intercept' },
    { item: 'C', group: 'alt', parameter: 'loading' },
    { item: 'C', group: 'alt', parameter: 'intercept' },
    { item: 'x3', group: 'alt', parameter: 'residual' },
    { item: 'B', group: 'alt', parameter: 'residual' },
  ],
} as const satisfies SecondOrderOptions

// Enumerating the 13 independent signs reproduces the exact means and covariance.
export function observations() {
  const items = Object.values(settings.factors).flat()
  return ['ref', 'alt'].flatMap((site, g) =>
    Array.from({ length: 8192 }, (_, code) => {
      const sign = (k: number) => (code & (1 << k) ? 1 : -1)
      const general = g / 16 + (sign(0) * (6 + g)) / 8
      const traits = [8, 6, 9 + g].map(
        (b, f) =>
          (general * b) / 8 +
          (f === 2 ? g / 8 : 0) +
          (sign(1 + f) * (4 + f + (f === 1 ? g : 0))) / 8,
      )
      const loadings = [8, 7 + g, 9, 8, 10, 6, 8, 9, 7]
      return {
        site,
        ...Object.fromEntries(
          items.map((item, i) => [
            item,
            (traits[Math.floor(i / 3)] * loadings[i]) / 8 +
              (i === 1 ? g / 4 : 0) +
              (sign(i + 4) * (5 + (i === 2 ? g : 0))) / 8,
          ]),
        ),
      }
    }),
  )
}

export const ordinalSettings = {
  factors: { A: ['x1', 'x2'], B: ['x3', 'x4'], C: ['x5', 'x6'] },
  group: 'site',
  estimator: 'WLSMV',
} as const satisfies SecondOrderOptions

// The sign correlations are 1/4 within a trait and 1/8 across traits.
// Six pairwise independent bits split each sign into inner and outer categories.
export function ordinalObservations(binary = 0) {
  const items = Object.values(ordinalSettings.factors).flat()
  const records = []
  for (let code = 0; code < 64; code++) {
    const signs = items.map((_, i) => (code & (1 << i) ? 1 : -1))
    let count = 8
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < i; j++)
        count += signs[i] * signs[j] * (Math.floor(i / 2) === Math.floor(j / 2) ? 2 : 1)
    for (let r = 0; r < count * 8; r++) {
      const row = Object.fromEntries(
        items.map((item, i) => {
          const mask = r & 7 & (i + 1),
            outer = (mask ^ (mask >> 1) ^ (mask >> 2)) & 1
          return [item, signs[i] * (1 + (i < binary ? 0 : outer))]
        }),
      )
      for (const site of ['a', 'b']) records.push({ site, ...row })
    }
  }
  return records
}
