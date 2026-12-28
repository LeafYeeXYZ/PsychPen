# PsychPen

[![npm version](https://img.shields.io/npm/v/psychpen?logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/psychpen)
[![Node.js compatibility](https://img.shields.io/node/v/psychpen?logo=nodedotjs&logoColor=white&color=43853D)](#installation)
[![TypeScript declarations](https://img.shields.io/npm/types/psychpen?logo=typescript&logoColor=white&color=3178C6)](docs/en/api.md)
[![License](https://img.shields.io/npm/l/psychpen?logo=gnu&logoColor=white&color=4053A4)](LICENSE)

**A pure TypeScript statistics library and a browser-based statistical application.**

[Open Web App](https://psychpen.leaf.place) · [Documentation](https://psychpen.leaf.place/docs/en/) · [API Reference](https://psychpen.leaf.place/docs/en/api/) · [Benchmarks](docs/en/benchmarks.md) · [简体中文](README.zh-CN.md)

Run statistical analyses in Node.js or the browser, from basic hypothesis tests to structural equation modeling. Use the same statistical engine through an interactive web app with data visualization and report export.

**48 statistical methods · Zero runtime dependencies**

## Installation

```sh
npm install psychpen
```

The package ships ES modules and TypeScript declarations for Node.js 20+ and browsers with ES2023 support.

## Quick start

```ts
import { pearson, spearman, linearRegression, kmeans1d } from 'psychpen'

const x = [1, 2, 3, 4, 5]
const y = [1, 3, 2, 5, 4]

pearson(x, y).r // 0.8
spearman(x, y).rho // 0.8
linearRegression(x, y).r2 // 0.64
kmeans1d([9, 0, 1, 9, 10], 2) // [1, 0, 0, 1, 1]
```

For a confirmatory factor analysis, pass one record per participant. Each factor lists its indicator columns.

```ts
import { cfa } from 'psychpen/sem'

const result = cfa(data, {
  factors: {
    motivation: ['M1', 'M2', 'M3'],
    engagement: ['E1', 'E2', 'E3'],
  },
  estimator: 'MLR',
})

console.log(result.fit.cfi, result.fit.rmsea, result.loadings)
```

[Runnable examples for all methods](tests/packageExamples.mjs) · [Input formats and results](docs/en/api.md)

## Web app

Import a spreadsheet, score a questionnaire, fit a model and export the results to Word or Markdown. Calculations run locally in the browser. Switch between English and Chinese beside the theme button.

![Spearman correlation between reading interest and autonomy support in 300 simulated observations](readme/en/results.png)

1. Select **Open example** to load 300 simulated observations.
2. In **Statistics**, search for `Spearman`. Select `ReadingInterest` and `AutonomySupport`, then choose **Calculate**. You should get ρ = .436, two-tailed p < .001.
3. In **Plots**, plot `ReadingInterest` against `AutonomySupport`. Choose a [scatter plot with a fitted line and confidence band](readme/en/scatter.png), select **Plot**, then save SVG or PNG at 300 or 600 dpi.

[18 plot types](docs/en/plots.md) cover distributions, repeated measures, correlations and effect estimates. Add figures to the same Word or Markdown report as your statistical tables.

## Statistical methods

- Descriptives, contingency tables, t-tests, rank tests, correlations and sample size planning
- ANOVA, ANCOVA, MANOVA, linear and logistic regression, ROC curves and mixed models
- Mediation, moderation, item analysis, reliability, exploratory and confirmatory factor analysis, structural equation modeling and latent profiles

[48 worked examples](docs/en/methods.md) · [Library examples](docs/en/api.md)

## Performance

Median milliseconds per call across seven warm batches on an Apple M3. PsychPen and webR ran in Node.js. Native R ran via Rscript. All three used the same simulated observations. Timing excludes startup, package loading and file I/O.

| Method             |      N | PsychPen |      R |   webR |
| ------------------ | -----: | -------: | -----: | -----: |
| Spearman           |    240 |   0.0225 | 0.0716 | 0.4133 |
| OLS · 3 predictors |    240 |   0.0187 | 0.2547 | 1.4200 |
| Binary logistic    |    240 |   0.0836 | 0.5045 | 2.1333 |
| Mixed model · REML |    169 |   0.9514 | 15.420 | 48.333 |
| CFA · MLR          |    240 |   1.7019 | 113.75 | 373.00 |
| Path model · ML    |    240 |   0.2932 | 20.404 | 74.000 |
| OLS · 3 predictors | 12,000 |   0.6445 | 1.2053 | 4.5000 |

[All 13 cases, first calls and test conditions](docs/en/benchmarks.md) · [Raw timings](docs/package-benchmarks.csv)

## Numerical accuracy

Across 95 unrounded values, the largest absolute difference was 8.032 × 10⁻⁷ against R and 8.029 × 10⁻⁷ against webR. Both occurred in the scaled CFA χ². For the three-predictor regressions, the maximum was 1.72 × 10⁻¹².

[All 95 values](docs/package-accuracy.csv) · [Model settings](docs/en/benchmarks.md) · [Additional validation against R](docs/verification.md)

## Documentation

[User guide](docs/en/README.md) · [Data and privacy](docs/en/README.md#data-and-privacy) · [Scale scoring](docs/en/README.md#score-a-questionnaire) · [Analysis history and reports](docs/en/README.md#save-and-rerun-analyses) · [AI assistant](docs/en/README.md#ai-assistant) · [Mobile view](readme/en/mobile.png) · [Development](docs/en/development.md) · [Releases](https://github.com/LeafYeeXYZ/PsychPen/releases)

## License

[GPL-3.0](LICENSE) · [Third-party notices](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.25.0) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.25.0
