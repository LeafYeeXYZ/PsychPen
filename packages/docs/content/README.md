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

PsychPen uses ES modules. It runs in Node.js 20+ or a browser with ES2023 support.

```sh
npm install psychpen
```

```js
import { describe } from 'psychpen'

const { mean, sd } = describe([72, 78, 84])
console.log(mean, sd)
```

Use `bootstrap` for a mean or a custom statistic. The default is a 95% percentile interval from 1,000 resamples. This example uses 5,000 resamples for a BCa interval around the mean change. Each row holds one person’s measurements, keeping the pair together during resampling.

```js
import { bootstrap, mean } from 'psychpen'

const pairs = [
  [12, 15],
  [11, 10],
  [8, 12],
  [9, 11],
  [14, 15],
  [10, 16],
]
const { estimate, se, bias, ci } = bootstrap(
  pairs,
  (sample) => mean(sample.map(([before, after]) => after - before)),
  { samples: 5000, confidence: 0.95, method: 'bca', seed: 2026 },
)
console.log(estimate, se, bias, ci)
```

Import common functions directly from [`psychpen`](https://psychpen.leaf.place/docs/api/modules/psychpen/). See the [API reference](api.md) for module paths, parameters and return values.

[Software citation](../../../README.md#citation)
