# PsychPen

[![npm version](https://img.shields.io/npm/v/psychpen?logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/psychpen)
[![Node.js compatibility](https://img.shields.io/node/v/psychpen?logo=nodedotjs&logoColor=white&color=43853D)](docs/api.md)
[![TypeScript declarations](https://img.shields.io/npm/types/psychpen?logo=typescript&logoColor=white&color=3178C6)](docs/api.md)
[![License](https://img.shields.io/npm/l/psychpen?logo=gnu&logoColor=white&color=4053A4)](LICENSE)

**Pure TypeScript statistics library and web app · Zero runtime dependencies**

[Open Web App](https://psychpen.leaf.place) · [Documentation](https://psychpen.leaf.place/docs/) · [API Reference](https://psychpen.leaf.place/docs/api/) · [简体中文](README.zh-CN.md)

Run statistical analyses in Node.js or the browser, from hypothesis tests to structural equation modeling. Ask the web app’s [**AI assistant**](docs/assistant.md) to prepare data, run analyses, create plots and interpret results in plain language.

Supported [statistical methods](docs/statistics.md) include univariate/multivariate ANOVA, exploratory/confirmatory factor analysis, sample size estimation, ANCOVA, linear and logistic regression, ROC curves, mixed models, mediation, moderation, structural equation modeling, reliability analysis and latent profile analysis.

```sh
npm install psychpen
```

```typescript
import { cfa } from 'psychpen'

const { fit, loadings } = cfa(data, {
  factors: {
    motivation: ['M1', 'M2', 'M3'],
    engagement: ['E1', 'E2', 'E3'],
  },
  estimator: 'MLR',
})

console.log(fit.cfi, fit.rmsea, fit.srmr)
console.table(loadings)
```

## [Web app](https://psychpen.leaf.place)

Import your own data or choose from 22 public datasets. Score questionnaires, fit models and create plots in the browser. Export results to Word or Markdown.

The app supports [18 plot types](docs/plots.md) and exports figures as SVG or as PNG at 300 or 600 dpi.

## [Performance](docs/benchmarks.md#speed)

After warm-up on an Apple M3, PsychPen was **faster than R in all 79 tests** across 22 public datasets, with a median speedup of **21.9×**. The median speedup over webR was **126×** across 77 tests (excluding BIG5).

PsychPen automatically enables [**GPU acceleration**](docs/benchmarks.md#webgpu-on-large-samples) for large samples when supported. On BIG5 (N = 19,718), enabling GPU acceleration yielded speedups of **3.55×** for ordinal CFA (WLSMV) and **2.10×** for latent profile analysis.

![Times per call for eight analyses, with ratios relative to PsychPen on the CPU](readme/en/performance.svg)

## [Numerical accuracy](docs/benchmarks.md#numerical-accuracy-and-comparison-with-r)

PsychPen sets an **error limit of 10⁻¹²** for all continuous statistics.

The 79 tests across 22 public datasets yielded 2,130 statistical results. **Every PsychPen result met its error limit** when compared with [**independent reference values**](docs/benchmarks.md#independent-references). We computed these values using formulas, finite enumeration or numerical solutions at 100 decimal digits of precision and verified them at 150 digits.

The table below compares [pass rates](packages/psychpen/benchmarks/results/package-pass-rates.csv) for PsychPen and R using the same limits.

| 79 tests           | PsychPen | R (default) | R (adjusted) |
| ------------------ | -------: | ----------: | -----------: |
| All results passed |  100.00% |      77.22% |       78.48% |
| Mean pass rate     |  100.00% |      84.36% |       85.97% |

With default settings, **98.12%** of results (2,090 of 2,130) differed by at most **0.00005** between PsychPen and R. After we [adjusted R’s settings](docs/benchmarks.md#adjusted-r-settings) to improve fitting accuracy, only one absolute difference remained above this threshold (0.000491 for the scaled and shifted χ² in ordinal CFA on BIG5).

## License

[GPL-3.0](LICENSE) · [Third-party notices](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.28.1) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.28.1
