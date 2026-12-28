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

1. Select **Open example** to load 300 simulated observations.
2. In **Statistics**, search for `Spearman`. Select `ReadingInterest` and `AutonomySupport`, then choose **Calculate**. You should get ρ = .436, two-tailed p < .001.
3. In **Plots**, plot `ReadingInterest` against `AutonomySupport`. Choose a [scatter plot with a fitted line and confidence band](readme/en/scatter.png), select **Plot**, then save SVG or PNG at 300 or 600 dpi.

[18 plot types](docs/en/plots.md) cover distributions, repeated measures, correlations and effect estimates.

## Statistical methods

- Descriptives, contingency tables, t-tests, rank tests, correlations and sample size planning
- ANOVA, ANCOVA, MANOVA, linear and logistic regression, ROC curves and mixed models
- Mediation, moderation, item analysis, reliability, exploratory and confirmatory factor analysis, structural equation modeling and latent profiles

[48 worked examples](docs/en/methods.md) · [Library examples](docs/en/api.md)

## Performance

After warm-up on an Apple M3, PsychPen was **fastest in all 72 tests** across 21 public datasets. Median speedups were **19.2×** over R and **110×** over webR.

![Times and ratios for the eight analyses that took PsychPen the longest](readme/en/performance.svg)

## Numerical agreement

Of 454 results, **372 (81.94%) were within 10⁻⁸ of R**. **Only 17 differed by more than 10⁻⁶**. Some of the differences shown in the chart below arose from limited numerical precision under R’s default settings.

> \* For all six estimates from the random-slope model, PsychPen had smaller absolute errors than R at its default settings, using the closed-form REML solution as the reference. After increasing the number of initial EM iterations in R’s `nlme` from 25 to 100, all six absolute differences between PsychPen and R were below 10⁻¹².
>
> \*\* For the five thresholds and the N1 coefficient in the bfi ordinal logistic regression, all six PsychPen estimates differed by less than 10⁻¹⁴ from an independent numerical solution computed with 70 decimal digits of precision. Starting from the default estimates returned by `MASS::polr` in R, three Newton steps brought all six estimates within 10⁻¹⁴ of PsychPen’s results.

![The 17 results that differ from R by more than 10⁻⁶, largest difference first](readme/en/agreement.svg)

[Results and data sources](docs/en/benchmarks.md) · [Timings](docs/package-benchmarks.csv) · [R comparison](docs/package-accuracy.csv)

## Documentation

[User guide](docs/en/README.md) · [Data and privacy](docs/en/README.md#data-and-privacy) · [Scale scoring](docs/en/README.md#score-a-questionnaire) · [Analysis history and reports](docs/en/README.md#save-and-rerun-analyses) · [AI assistant](docs/en/README.md#ai-assistant) · [Mobile view](readme/en/mobile.png) · [Development](docs/en/development.md) · [Releases](https://github.com/LeafYeeXYZ/PsychPen/releases)

## License

[GPL-3.0](LICENSE) · [Third-party notices](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.26.1) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.26.1
