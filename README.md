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

After warm-up on an Apple M3, PsychPen was **faster than R in all 79 tests** across 22 public datasets, with a median speedup of **21.9×**. In the 77 tests comparing PsychPen with webR (excluding BIG5), the median speedup was **126×**.

PsychPen automatically enables **GPU acceleration** for large samples when supported. On BIG5 (N = 19,718), GPU acceleration sped up ordinal CFA (WLSMV) by **3.55×** and latent profile analysis by **2.10×** compared with CPU-only runs.

![Times per call for eight analyses, with ratios relative to PsychPen on the CPU](readme/en/performance.svg)

[Per-run timings](docs/package-benchmarks.csv) · [BIG5 per-run timings for CPU, GPU and R](docs/gpu-benchmarks.csv)

## Numerical accuracy

PsychPen sets an **error limit of 10⁻¹²** for all continuous statistics.

The 79 tests across 22 public datasets yielded 2,130 statistical results. **Every PsychPen result met its error limit** when compared with **independent reference values**. We computed these values using formulas, finite enumeration or numerical solutions at 100 decimal digits of precision and verified them at 150 digits.

The table below compares pass rates for PsychPen and R using the same limits.

| 79 tests           | PsychPen | R (default) | R (adjusted) |
| ------------------ | -------: | ----------: | -----------: |
| All results passed |  100.00% |      77.22% |       78.48% |
| Mean pass rate     |  100.00% |      84.36% |       85.97% |

> With default settings, **98.12%** of results (2,090 of 2,130) differed by at most **0.00005** between PsychPen and R. After we adjusted R’s settings to improve the numerical accuracy of model fitting, only the difference in the scaled and shifted χ² for ordinal CFA on BIG5 remained above this threshold. The absolute difference was 0.000491 and the relative difference was about 6.69 × 10⁻⁹.

[Results by test](docs/package-pass-rates.csv) · [Methods and references](docs/en/benchmarks.md#numerical-accuracy-and-comparison-with-r) · [Adjusted R settings](docs/en/benchmarks.md#adjusted-r-settings)

## Documentation

[User guide](docs/en/README.md) · [Data and privacy](docs/en/README.md#data-and-privacy) · [Scale scoring](docs/en/README.md#score-a-questionnaire) · [Analysis history and reports](docs/en/README.md#save-and-rerun-analyses) · [AI assistant](docs/en/README.md#ai-assistant) · [Development](docs/en/development.md) · [Releases](https://github.com/LeafYeeXYZ/PsychPen/releases)

## License

[GPL-3.0](LICENSE) · [Third-party notices](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.28.0) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.28.0
