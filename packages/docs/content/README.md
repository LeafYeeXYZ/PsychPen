# Quick start

## Web app

On the [home page](https://psychpen.leaf.place/), select **Import data** or **Public datasets** to open a dataset. You can use [Tools](tools.md) to plan sample sizes or convert between test statistics and p-values without loading data.

- [Variables](variables.md) lets you transform variables, define missing values and impute missing data.
- [Statistics](statistics.md) lets you choose and run an analysis.
- [Plots](plots.md) lets you create scatterplots, distribution charts, composition charts and more.

You can add statistical results and plots to a [statistical report](reports.md#build-a-report) and export it as Word or Markdown.

## AI assistant

Use the built-in [AI assistant](assistant.md) to prepare data, run statistical analyses, create plots and interpret results through conversation.

PsychPen plans to support [WebMCP](https://webmachinelearning.github.io/webmcp/) so external agents can use its features.

## Statistics library

PsychPen uses ES modules and runs in Node.js 22+ or browsers that support ES2023. Some methods use WebAssembly SIMD for acceleration and fall back to JavaScript automatically.

```sh
npm install psychpen
```

```js
import { readFile } from 'node:fs/promises'

import { cfa } from 'psychpen'
import { readCsv } from 'psychpen/sheet'

const { rows } = await readCsv(await readFile('survey.csv'))
const result = cfa(rows, { factors: { stress: ['a', 'b', 'c', 'd'] } })

console.log(result)
```

All public APIs have documentation comments. See the [API reference](https://psychpen.leaf.place/docs/api/).

[Software citation](../../../README.md#citation)
