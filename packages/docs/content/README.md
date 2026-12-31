# Quick start

## Web app

On the [home page](data.md), select **Import data** or **Public datasets** to open a dataset. You can use [Tools](tools.md) to plan sample sizes or convert between test statistics and p-values without loading data.

- [Variables](variables.md) lets you transform variables, define missing values and impute missing data.
- [Statistics](statistics.md) lets you choose and run an analysis.
- [Plots](plots.md) lets you create scatterplots, distribution charts, composition charts and more.

In Analysis history, you can [build a report](reports.md#build-a-report) from statistical results and plots and export it as Word or Markdown.

## AI assistant

Use the built-in [AI assistant](assistant.md) to prepare data, run statistical analyses, create plots and interpret results through conversation.

PsychPen plans to support [WebMCP](https://webmachinelearning.github.io/webmcp/) so external agents can use its features.

## Statistics library

PsychPen uses ES modules and runs in Node.js 20+ or browsers that support ES2023. Some methods use WebAssembly SIMD for acceleration and fall back to JavaScript automatically.

```sh
npm install psychpen
```

```js
import { describe } from 'psychpen'

const { mean, sd } = describe([72, 78, 84])
console.log(mean, sd)
```

All public APIs have documentation comments. See the [API reference](https://psychpen.leaf.place/docs/api/).

[Software citation](../../../README.md#citation)
