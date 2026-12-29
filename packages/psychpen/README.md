# PsychPen

A pure TypeScript statistics library for Node.js and browsers. Run hypothesis tests, regression, psychometrics, mixed models and structural equation models with the same engine as the [web app](https://psychpen.leaf.place).

**Zero runtime dependencies · 48 statistical methods · Fully typed**

[API reference](https://psychpen.leaf.place/docs/en/api/) · [Library guide for v3.28.0](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.28.0/docs/en/api.md) · [Examples for every method](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.28.0/tests/packageExamples.mjs) · [Benchmarks against R and webR](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.28.0/docs/en/benchmarks.md) · [简体中文](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.28.0/docs/api.md)

## Install

```sh
npm install psychpen
```

Use ES modules in Node.js 20+ or a browser with ES2023 support. TypeScript declarations are included.

## Correlation and regression

```ts
import { linearRegression, pearson, spearman } from 'psychpen'

const x = [1, 2, 3, 4, 5]
const y = [1, 3, 2, 5, 4]

const { r, p } = pearson(x, y)
const { rho } = spearman(x, y)
const { coefficients, r2 } = linearRegression(x, y)

console.log(r, p, rho) // 0.8, about 0.104, 0.8
console.log(coefficients, r2) // approximately [0.6, 0.8], 0.64
```

Use one numeric array per variable, in the same observation order. For multiple regression pass `linearRegression([x1, x2], y)`. PsychPen adds the intercept and returns it first.

## One-dimensional K-means

```ts
import { kmeans1d } from 'psychpen/descriptive'

const groups = kmeans1d([9, 0, 1, 9, 10], 2) // [1, 0, 0, 1, 1]
```

For a fixed number of groups, `kmeans1d` minimizes the within-group sum of squares. It returns labels in input order, starting at 0 for the lowest group. Equal values stay together. Choose at most as many groups as there are distinct values.

## Figure data

Compute bin counts, error bars and fitted curves without a browser. Units and rounding stay with the renderer.

```ts
import { histogram, meanSummary, meanError } from 'psychpen/descriptive'
import { fitTrend } from 'psychpen/regression'

const x = [1, 2, 3, 4, 5]
const y = [1, 3, 2, 5, 4]
const { n, mean, sd } = meanSummary(y)
const half = meanError(n, sd, 'ci')
const counts = histogram(y, { bins: 2 }).map((bin) => bin.count) // [2, 3]
const fit = fitTrend(x, y)
const predicted = fit.predict(3) // 3
const interval = fit.interval(3)
```

`half` is the half-width of a 95% t interval around `mean`. The linear trend returns a pointwise 95% confidence interval for the mean response. See [figure statistics](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.28.0/docs/en/api.md#figure-statistics) for quantiles, densities and other fits.

## Confirmatory factor analysis

```ts
import { cfa } from 'psychpen/sem'

function analyze(data: Record<string, number>[]) {
  const result = cfa(data, {
    factors: {
      motivation: ['M1', 'M2', 'M3'],
      engagement: ['E1', 'E2', 'E3'],
    },
    estimator: 'MLR',
  })
  return { cfi: result.fit.cfi, rmsea: result.fit.rmsea, loadings: result.loadings }
}
```

Pass one record per participant. The first item of each factor fixes its scale. For incomplete continuous data, set `missing: 'fiml'` with ML or MLR.

## License

[GPL-3.0](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.28.0/LICENSE) · [jStat notice](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.28.0/packages/psychpen/licenses/jstat.txt)
