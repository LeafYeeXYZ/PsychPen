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
