# PsychPen

[![npm version](https://img.shields.io/npm/v/psychpen?logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/psychpen)
[![Node.js compatibility](https://img.shields.io/node/v/psychpen?logo=nodedotjs&logoColor=white&color=43853D)](https://psychpen.leaf.place/docs/api/)
[![TypeScript declarations](https://img.shields.io/npm/types/psychpen?logo=typescript&logoColor=white&color=3178C6)](https://psychpen.leaf.place/docs/api/)
[![License](https://img.shields.io/npm/l/psychpen?logo=gnu&logoColor=white&color=4053A4)](LICENSE)

**TypeScript statistics library and web app · Zero runtime dependencies**

[Open Web App](https://psychpen.leaf.place) · [Documentation](https://psychpen.leaf.place/docs/) · [API Reference](https://psychpen.leaf.place/docs/api/) · [简体中文](README.zh-CN.md)

Run statistical analyses in Node.js or the browser, from hypothesis tests to structural equation modeling. Ask the web app’s [**AI assistant**](https://psychpen.leaf.place/docs/assistant/) to prepare data, run analyses, create plots and interpret results in plain language.

PsychPen’s [statistical methods](https://psychpen.leaf.place/docs/statistics/) include ANOVA, MANOVA, ANCOVA, EFA, CFA, sample size estimation, linear and logistic regression, ROC curve analysis, mixed-effects modeling, mediation and moderation analysis, SEM, reliability analysis, and LPA, among others.

`psychpen/sheet` can also read Excel, CSV, TXT, SPSS (SAV), Stata (DTA), Parquet and JSON files and export data as XLSX, CSV or JSON.

```sh
npm install psychpen
```

```typescript
import { readFile } from 'node:fs/promises'

import { cfa } from 'psychpen'
import { readCsv } from 'psychpen/sheet'

const { rows } = await readCsv(await readFile('survey.csv'))
const result = cfa(rows, { factors: { stress: ['a', 'b', 'c', 'd'] } })

console.log(result)
```

## Web app

In the [web app](https://psychpen.leaf.place), import your own data or choose from 22 public datasets. Score questionnaires, fit models and create plots in the browser. Export results to Word or Markdown.

## Performance

PsychPen builds on optimizations in modern JavaScript engines and uses WebAssembly and SIMD to accelerate core numerical operations. It automatically enables multithreading when appropriate.

After warm-up on an Apple M3, PsychPen was **faster than R and webR in all 96 tests** across 22 public datasets.

| Workload | Tests | Median speedup vs R | Median speedup vs webR |
| -------- | ----: | ------------------: | ---------------------: |
| High     |    32 |               42.9× |                   160× |
| Medium   |    32 |               19.3× |                   108× |
| Low      |    32 |               15.4× |                   111× |
| Overall  |    96 |               20.3× |                   124× |

The chart below shows a few examples.

![Times per call for eight analyses, with ratios relative to PsychPen](readme/en/performance.svg)

## Numerical accuracy

PsychPen sets an **error limit of 10⁻¹²** for all continuous statistics.

The 96 tests across 22 public datasets yielded 2,277 statistical results. **Every PsychPen result met its error limit** when compared with [**independent reference values**](https://psychpen.leaf.place/docs/accuracy/#independent-references). We computed these values using formulas, finite enumeration or numerical solutions at 100 decimal digits of precision and verified them at 150 digits.

The table below compares [pass rates](packages/psychpen/benchmarks/results/package-pass-rates.csv) for PsychPen and R using the same limits.

| 96 tests           | PsychPen | R (default) | R (adjusted) |
| ------------------ | -------: | ----------: | -----------: |
| All results passed |  100.00% |      80.21% |       81.25% |
| Mean pass rate     |  100.00% |      87.11% |       88.43% |

With default settings, **98.24%** of results (2,237 of 2,277) differed by at most **0.00005** between PsychPen and R. After we [adjusted R’s settings](https://psychpen.leaf.place/docs/accuracy/#adjusted-r-settings) to improve fitting accuracy, only one absolute difference remained above this threshold (0.000491 for the scaled and shifted χ² in ordinal CFA on BIG5).

## License

[GPL-3.0](LICENSE) · [Third-party notices](public/licenses)

## Citation

Ye, Y. (2027). _PsychPen: A TypeScript statistics library and web app_ (Version 3.37.0) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.37.0
