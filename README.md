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

> _Another 14 CFA results use different scales or definitions. We report their raw values separately and exclude them from the 454 comparisons._

Of the 454 results, **445 (98.02%)** met these limits in PsychPen and **356 (78.41%)** in R with its default settings.

> _The 9 PsychPen results above their limits were six Games–Howell interval endpoints and three Tukey interval half-widths. The largest absolute error was 1.17 × 10⁻⁷ at a Games–Howell endpoint._

For each method and statistic, the table shows the largest absolute difference from PsychPen in each column. We omit all 224 results checked by direct calculation because PsychPen met every limit. For another 136 omitted results, both default outputs met the limit against the high-precision solution and differed from each other by no more than that limit.

| Method               | Statistic              | vs. high-precision solution | vs. R (default) |         vs. R (adjusted) |
| -------------------- | ---------------------- | --------------------------: | --------------: | -----------------------: |
| Tukey HSD            | Interval half-width    |                6.76 × 10⁻¹¹ |    2.27 × 10⁻¹³ |                        – |
| Games–Howell         | Lower limit            |                 1.17 × 10⁻⁷ |    5.43 × 10⁻¹¹ |                        – |
| Games–Howell         | Upper limit            |                 1.17 × 10⁻⁷ |    5.43 × 10⁻¹¹ |                        – |
| Binary logistic      | Intercept              |                1.33 × 10⁻¹⁵ |     1.18 × 10⁻⁸ | 3.55 × 10⁻¹⁵<sup>a</sup> |
| Binary logistic      | Slope                  |                1.93 × 10⁻¹⁷ |    3.44 × 10⁻¹⁰ | 1.91 × 10⁻¹⁷<sup>a</sup> |
| Binary logistic      | Intercept SE           |                2.08 × 10⁻¹⁶ |     2.35 × 10⁻⁵ |  1.02 × 10⁻⁹<sup>a</sup> |
| Binary logistic      | Slope SE               |                4.28 × 10⁻¹⁸ |     7.01 × 10⁻⁷ | 3.03 × 10⁻¹¹<sup>a</sup> |
| Binary logistic      | Likelihood ratio χ²    |                 9.4 × 10⁻¹⁵ |    1.42 × 10⁻¹² | 1.36 × 10⁻¹²<sup>a</sup> |
| Ordinal logistic     | Slope                  |                3.86 × 10⁻¹⁶ |     3.79 × 10⁻⁶ |   9.5 × 10⁻⁹<sup>b</sup> |
| Ordinal logistic     | Threshold              |                2.61 × 10⁻¹⁵ |     1.13 × 10⁻⁵ |  1.07 × 10⁻⁷<sup>b</sup> |
| Ordinal logistic     | AIC                    |                1.49 × 10⁻¹³ |     1.05 × 10⁻⁷ | 5.64 × 10⁻¹¹<sup>b</sup> |
| Ordinal logistic     | BIC                    |                6.75 × 10⁻¹³ |     1.05 × 10⁻⁷ | 5.64 × 10⁻¹¹<sup>b</sup> |
| Multinomial logistic | Intercept              |                1.05 × 10⁻¹⁵ |     7.02 × 10⁻⁶ |     2 × 10⁻⁷<sup>c</sup> |
| Multinomial logistic | Slope                  |                3.18 × 10⁻¹⁷ |      7.5 × 10⁻⁷ |  3.39 × 10⁻⁹<sup>c</sup> |
| Multinomial logistic | AIC                    |                1.14 × 10⁻¹⁴ |     3.54 × 10⁻⁹ | 2.27 × 10⁻¹³<sup>c</sup> |
| Multinomial logistic | BIC                    |                1.69 × 10⁻¹⁴ |     3.54 × 10⁻⁹ | 2.27 × 10⁻¹³<sup>c</sup> |
| McDonald’s ω         | ω                      |                2.35 × 10⁻¹⁷ |     8.85 × 10⁻⁸ | 2.41 × 10⁻¹⁰<sup>e</sup> |
| EFA                  | Loading                |                1.53 × 10⁻¹⁶ |     7.67 × 10⁻⁷ | 1.17 × 10⁻¹⁰<sup>d</sup> |
| CFA (ML)             | Standardized loading   |                6.78 × 10⁻¹⁰ |     3.44 × 10⁻⁷ |                        – |
| CFA (ML)             | Unstandardized loading |                6.48 × 10⁻¹⁰ |     6.29 × 10⁻⁷ |                        – |
| CFA (ML)             | Loading SE             |                1.41 × 10⁻¹⁰ |      1.3 × 10⁻⁷ |                        – |
| CFA (MLR)            | Scaled χ²              |                8.31 × 10⁻¹³ |     9.52 × 10⁻⁶ |                        – |
| CFA (MLR)            | CFI                    |                1.08 × 10⁻¹⁵ |     1.13 × 10⁻⁸ |                        – |
| CFA (MLR)            | TLI                    |                1.63 × 10⁻¹⁵ |     1.69 × 10⁻⁸ |                        – |
| CFA (MLR)            | Standardized loading   |                4.07 × 10⁻¹⁴ |     3.44 × 10⁻⁷ |                        – |
| CFA (MLR)            | Unstandardized loading |                 6.6 × 10⁻¹⁴ |     6.29 × 10⁻⁷ |                        – |
| CFA (MLR)            | Loading SE             |                2.55 × 10⁻¹⁴ |     2.59 × 10⁻⁷ |                        – |
| CFA (FIML)           | Scaled χ²              |                4.16 × 10⁻¹¹ |     2.91 × 10⁻⁵ |                        – |
| CFA (FIML)           | CFI                    |                1.52 × 10⁻¹⁴ |     4.26 × 10⁻⁸ |                        – |
| CFA (FIML)           | TLI                    |                3.04 × 10⁻¹⁴ |     8.53 × 10⁻⁸ |                        – |
| CFA (FIML)           | Standardized loading   |                7.33 × 10⁻¹⁴ |     7.13 × 10⁻⁸ |                        – |
| CFA (FIML)           | Unstandardized loading |                1.54 × 10⁻¹³ |     1.46 × 10⁻⁷ |                        – |
| CFA (WLSMV)          | Scaled χ²              |                 1.2 × 10⁻¹⁰ |     3.83 × 10⁻⁶ |                        – |
| Latent profiles      | Entropy                |                 6.7 × 10⁻¹⁴ |     4.83 × 10⁻⁸ |                        – |

> Adjusted R settings
>
> <sup>a</sup> Binary logistic regression, `stats::glm` with `glm.control(epsilon = 1e-14)` <br />
> <sup>b</sup> Ordinal logistic regression, `MASS::polr` with `control = list(reltol = 1e-12)` <br />
> <sup>c</sup> Multinomial logistic regression, `nnet::multinom` with `reltol = 1e-12` <br />
> <sup>d</sup> Single-factor ML loadings, `stats::factanal` with `control = list(opt = list(factr = 1000))` <br />
> <sup>e</sup> Single-factor ω, MINRES with L-BFGS-B in `stats::optim` and `control = list(factr = 1000)` (a separate attempt with `factr = 1` failed to converge)

[Accuracy and performance guidelines](docs/en/development.md#numerical-accuracy-and-performance) · [Full table and data sources](docs/en/benchmarks.md#numerical-accuracy-and-comparison-with-r) · [Individual references and errors](docs/package-precision.csv) · [Default outputs](docs/package-accuracy.csv)

## Documentation

[User guide](docs/en/README.md) · [Data and privacy](docs/en/README.md#data-and-privacy) · [Scale scoring](docs/en/README.md#score-a-questionnaire) · [Analysis history and reports](docs/en/README.md#save-and-rerun-analyses) · [AI assistant](docs/en/README.md#ai-assistant) · [Mobile view](readme/en/mobile.png) · [Development](docs/en/development.md) · [Releases](https://github.com/LeafYeeXYZ/PsychPen/releases)

## License

[GPL-3.0](LICENSE) · [Third-party notices](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.26.2) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.26.2
