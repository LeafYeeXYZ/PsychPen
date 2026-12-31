# Quick start

[Open PsychPen](https://psychpen.leaf.place) · [中文手册](zh-CN/README.md) · [Web app](#web-app) · [Statistics library](#statistics-library) · [npm](https://www.npmjs.com/package/psychpen) · [API reference](https://psychpen.leaf.place/docs/api/) · [Speed and accuracy](benchmarks.md)

## Web app

1. Select **Import data** or drag a file onto the home page. To try one of the [22 public datasets](benchmarks.md#data-and-models), select **Public datasets** and click a row.
2. In **Variables**, check column names, missing values and group codes. Apply any scoring rules or filters here.
3. In **Statistics**, choose a method, select the variables and click **Calculate**. Check the sample size and variable order in the report.
4. In **Analysis history**, select the results to include and choose **Build report** to export Word or Markdown.

### Find a task

| Guide                        | Tasks                                                               |
| ---------------------------- | ------------------------------------------------------------------- |
| [Data](data.md)              | Import files, check the data and export filtered rows               |
| [AI assistant](assistant.md) | Choose a service and check sources                                  |
| [Variables](variables.md)    | Define missing values, score items, reshape data and filter rows    |
| [Statistics](statistics.md)  | Choose a method, set up the analysis and interpret results          |
| [Plots](plots.md)            | Choose a chart, check the values and save the figure                |
| [Tools](tools.md)            | Plan sample size, explore distributions and convert test statistics |
| [Reports](reports.md)        | Compare results, rerun analyses and export tables and figures       |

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

Import common functions directly from [`psychpen`](https://psychpen.leaf.place/docs/api/modules/psychpen/). See the [API reference](api.md) for module paths, parameters and return values.

[Software citation](../../../README.md#citation)
