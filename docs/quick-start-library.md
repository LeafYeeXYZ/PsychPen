[Quick start (Web)](README.md) · [简体中文](zh-CN/quick-start-library.md) · [npm](https://www.npmjs.com/package/psychpen)

# Quick start (Library)

PsychPen uses ES modules. It runs in Node.js 20+ or a browser with ES2023 support.

```sh
npm install psychpen
```

Use `describe` to calculate the mean and sample standard deviation of a set of scores.

```js
import { describe } from 'psychpen'

const { mean, sd } = describe([72, 78, 84])
console.log(mean, sd)
```

Import common functions directly from [`psychpen`](https://psychpen.leaf.place/docs/api/modules/psychpen/). See the [API reference](api.md) for module paths, parameters and return values.
