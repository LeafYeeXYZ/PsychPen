# Quick start

## Web app

1. Select **Import data** or drag a file onto the home page. To try one of the [22 public datasets](benchmarks.md#data-and-models), select **Public datasets** and click a row.
2. In **Variables**, check column names, missing values and group codes. Apply any scoring rules or filters here.
3. In **Statistics**, choose a method, select the variables and click **Calculate**. Check the sample size and variable order in the report.
4. In **Analysis history**, select the results to include and choose **Build report** to export Word or Markdown.

## Statistics library

PsychPen uses ES modules. It runs in Node.js 20+ or a browser with ES2023 support. PsychPen can use WebAssembly SIMD for correlation matrices, regression, ANOVA, factor analysis, mixed models, structural equation models, latent profile analysis and bootstrap resampling. It falls back to JavaScript automatically.

```sh
npm install psychpen
```

```js
import { describe } from 'psychpen'

const { mean, sd } = describe([72, 78, 84])
console.log(mean, sd)
```

Import common functions directly from [`psychpen`](https://psychpen.leaf.place/docs/api/modules/psychpen/). See the [API reference](https://psychpen.leaf.place/docs/api/) for module paths, parameters and return values.

[Software citation](../../../README.md#citation)
