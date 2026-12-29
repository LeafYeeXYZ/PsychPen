# PsychPen

[![npm version](https://img.shields.io/npm/v/psychpen?logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/psychpen)
[![Node.js compatibility](https://img.shields.io/node/v/psychpen?logo=nodedotjs&logoColor=white&color=43853D)](#installation)
[![TypeScript declarations](https://img.shields.io/npm/types/psychpen?logo=typescript&logoColor=white&color=3178C6)](docs/en/api.md)
[![License](https://img.shields.io/npm/l/psychpen?logo=gnu&logoColor=white&color=4053A4)](LICENSE)

**A pure TypeScript statistics library and a browser-based statistical application.**

[Open Web App](https://psychpen.leaf.place) · [Documentation](https://psychpen.leaf.place/docs/en/) · [API Reference](https://psychpen.leaf.place/docs/en/api/) · [Benchmarks](docs/en/benchmarks.md) · [简体中文](README.zh-CN.md)

Run statistical analyses in Node.js or the browser, from hypothesis tests to structural equation modeling. Ask the web app’s [**AI assistant**](docs/en/assistant.md) to prepare data, run analyses, create plots and interpret results in plain language.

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

Score questionnaires, fit models and create plots in the browser. Export results to Word or Markdown.

![Spearman correlation between reading interest and autonomy support in 300 simulated observations](readme/en/results.png)

In the 300 simulated observations shown above, reading interest and autonomy support were positively correlated (Spearman’s ρ = .436, two-tailed p < .001). A [scatter plot with a fitted line and confidence band](readme/en/scatter.png) shows the relationship.

Choose from [18 plot types](docs/en/plots.md) and export plots as SVG or as PNG at 300 or 600 dpi.

## Statistical methods

- Descriptives, contingency tables, t-tests, rank tests, correlations and sample size planning
- ANOVA, ANCOVA, MANOVA, linear and logistic regression, ROC curves and mixed models
- Mediation, moderation, item analysis, reliability, exploratory and confirmatory factor analysis, structural equation modeling and latent profiles

[48 worked examples](docs/en/methods.md) · [Library examples](docs/en/api.md)

## Performance

After warm-up on an Apple M3, PsychPen was **fastest in all 72 tests** across 21 public datasets. Median speedups were **21.1×** over R and **110×** over webR.

![Times and ratios for the eight analyses that took PsychPen the longest](readme/en/performance.svg)

[Timings](docs/package-benchmarks.csv)

## Numerical accuracy

For ordinary, well-conditioned data, PsychPen sets one error limit per type of statistic.

| Statistic or method                                                                                                                            | Limit |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ----: |
| Counts, sample sizes, integer degrees of freedom and deterministic discrete choices                                                            |     0 |
| Continuous statistics not listed separately, including descriptive statistics, correlations, regression, single-factor EFA and single-factor ω | 10⁻¹² |
| Multifactor EFA and mixed models                                                                                                               | 10⁻¹⁰ |
| CFA, SEM and latent profile analysis                                                                                                           |  10⁻⁸ |

The 21 public datasets yielded 454 comparable results. We computed independent references at 100 decimal digits of working precision, using direct calculations (formulas or finite enumeration) for 224 results and high-precision numerical solutions for 230.

**PsychPen met these targets for all 454 results, while R met them for only 356 (78.41%) with default settings**. [Adjusting R’s parameters](docs/en/benchmarks.md#adjusted-r-settings) raised its total to 369 (81.28%).

_The table below lists 14 additional CFA results excluded from the 454 comparisons because the programs use different scales or definitions._

| Dataset · Estimator | Excluded statistics                                         | Count | Reason                                                                                                            |
| ------------------- | ----------------------------------------------------------- | ----: | ----------------------------------------------------------------------------------------------------------------- |
| HS1939 · ML, MLR    | SRMR, AIC and BIC for each model                            |     6 | PsychPen estimates item intercepts. R’s lavaan omits them by default.                                             |
| bfi · WLSMV         | Unstandardized loadings for N2–N5 and their standard errors |     8 | For each underlying response, PsychPen fixes the residual variance at 1 and lavaan fixes the total variance at 1. |

[Accuracy and performance guidelines](docs/en/development.md#numerical-accuracy-and-performance) · [Full table and data sources](docs/en/benchmarks.md#numerical-accuracy-and-comparison-with-r) · [Individual references and errors](docs/package-precision.csv) · [Default outputs](docs/package-accuracy.csv)

## Documentation

[User guide](docs/en/README.md) · [Data and privacy](docs/en/README.md#data-and-privacy) · [Scale scoring](docs/en/README.md#score-a-questionnaire) · [Analysis history and reports](docs/en/README.md#save-and-rerun-analyses) · [AI assistant](docs/en/README.md#ai-assistant) · [Development](docs/en/development.md) · [Releases](https://github.com/LeafYeeXYZ/PsychPen/releases)

## License

[GPL-3.0](LICENSE) · [Third-party notices](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.26.2) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.26.2
